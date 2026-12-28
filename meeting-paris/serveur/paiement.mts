import Stripe from 'stripe'
import type { Base } from './db.mts'
import type { Config } from './config.mts'
import { hmac } from './securite.mts'
import { confirmer, liberer, rembourser } from './commandes.mts'

const client = (c: Config) => new Stripe(c.stripeCle, { httpClient: Stripe.createFetchHttpClient() })

export async function ouvrirPaiement(c: Config, db: Base, cmd: Awaited<ReturnType<typeof import('./commandes.mts').creerCommande>>) {
  const suivi = `#${cmd.id}.${cmd.jeton}`
  if (!c.stripeCle) return `/paiement-demo${suivi}` // atteint en démonstration seulement : la vente réelle exige une clé
  const article = (nom: string, prix: number, quantity: number, description?: string) => ({
    quantity, price_data: { currency: 'eur', unit_amount: prix, product_data: { name: nom, ...(description && { description }) } },
  })
  try {
    const s = await client(c).checkout.sessions.create({
      mode: 'payment', submit_type: 'pay', locale: 'fr',
      // Moyens de paiement : ceux activés dans Stripe (carte, Apple Pay, Google Pay, PayPal…), sauf ceux
      // confirmés après plusieurs jours, incompatibles avec la réservation limitée du stock.
      excluded_payment_method_types: ['sepa_debit', 'customer_balance', 'multibanco'],
      metadata: { commande: cmd.id }, payment_intent_data: { description: `Commande ${cmd.id}`, metadata: { commande: cmd.id } },
      customer_email: cmd.courriel, client_reference_id: cmd.id,
      line_items: [
        ...cmd.lignes.map(l => article(l.nom, l.prix, l.quantite, l.detail)),
        ...(cmd.port ? [article('Livraison à domicile', cmd.port, 1)] : []),
      ],
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${c.urlSite}/commande${suivi}`, cancel_url: `${c.urlSite}/panier`,
    }, { idempotencyKey: cmd.id })
    await db.query('UPDATE commandes SET session_stripe = $2 WHERE id = $1', [cmd.id, s.id])
    return s.url!
  } catch (e) {
    await liberer(db, cmd.id)
    throw e
  }
}

async function siPayee(db: Base, s: Stripe.Checkout.Session) {
  if (s.payment_status !== 'paid' || !s.client_reference_id) return null
  const neuf = await confirmer(db, s.client_reference_id, s.payment_intent as string | null, s.amount_total ?? -1)
  return neuf ? s.client_reference_id : null
}

/** Traite un webhook signé. Renvoie l'identifiant d'une commande qui vient d'être payée, sinon null. */
export async function traiterWebhook(c: Config, db: Base, secret: string, corps: string, signature: string) {
  const ev = await client(c).webhooks.constructEventAsync(corps, signature, secret)
  switch (ev.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      return siPayee(db, ev.data.object)
    case 'checkout.session.expired':
    case 'checkout.session.async_payment_failed':
      if (ev.data.object.client_reference_id) await liberer(db, ev.data.object.client_reference_id)
      return null
    case 'charge.refunded':
      if (ev.data.object.refunded && ev.data.object.payment_intent) await rembourser(db, ev.data.object.payment_intent as string)
      return null
  }
  return null
}

/** Filet de sécurité au retour du client, si le webhook tarde. */
export async function verifierPaiement(c: Config, db: Base, session: string) {
  return siPayee(db, await client(c).checkout.sessions.retrieve(session))
}

/** Commandes récentes dont le paiement a pu aboutir sans que nous en soyons avertis. Renvoie celles confirmées. */
export async function rattraper(c: Config, db: Base) {
  const { rows } = await db.query(`SELECT id, session_stripe FROM commandes WHERE session_stripe IS NOT NULL
    AND statut IN ('en_attente','expiree') AND cree_le BETWEEN now() - interval '3 hours' AND now() - interval '2 minutes' ORDER BY cree_le LIMIT 200`)
  const payees: string[] = []
  for (let i = 0; i < rows.length; i += 10)
    await Promise.all(rows.slice(i, i + 10).map(async r => {
      try { if (await verifierPaiement(c, db, r.session_stripe)) payees.push(r.id) }
      catch (e) { console.error('rattrapage', r.id, (e as Error).message) }
    }))
  return payees
}

// --- Notifications (webhook) : créées depuis /admin, secret conservé en base ---
const EVENEMENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
  'checkout.session.expired', 'charge.refunded'] as const
type Webhook = { id: string; secret: string; cle: string }
/** Empreinte de la clé : un webhook créé avec une autre clé (test ou production) n'est pas réutilisé. */
const empreinte = (c: Config) => hmac(c.sessionSecret, c.stripeCle).slice(0, 16)

async function webhookEnregistre(c: Config, db: Base): Promise<Webhook | null> {
  const { rows: [r] } = await db.query(`SELECT valeur FROM reglages WHERE cle = 'stripe_webhook'`)
  return r && r.valeur.cle === empreinte(c) ? r.valeur : null
}
export const secretWebhook = async (c: Config, db: Base) => c.stripeWebhook || (await webhookEnregistre(c, db))?.secret || null

export async function activerWebhook(c: Config, db: Base) {
  const s = client(c), ancien = await webhookEnregistre(c, db)
  const w = await s.webhookEndpoints.create({
    url: `${c.urlSite}/api/stripe`, enabled_events: [...EVENEMENTS], description: 'Tera Meeting Pastef France',
  })
  const v: Webhook = { id: w.id, secret: w.secret!, cle: empreinte(c) }
  await db.query(`INSERT INTO reglages VALUES ('stripe_webhook', $1::jsonb) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur`, [JSON.stringify(v)])
  // Ne retire que le webhook que cette application avait elle-même créé.
  if (ancien) await s.webhookEndpoints.del(ancien.id).catch(e => console.error('ancien webhook', e.message))
}

export async function etatStripe(c: Config, db: Base) {
  if (!c.stripeCle) return { cle: false }
  const etat = { cle: true, test: c.stripeTest, valide: true, erreur: '', webhook: !!await secretWebhook(c, db), joignable: false }
  try { await client(c).checkout.sessions.list({ limit: 1 }) }
  catch (e) { etat.valide = false; etat.erreur = (e as Error).message }
  // Sans signature, notre propre adresse doit répondre 400. Un 401 signale la protection par mot de passe de Netlify.
  if (etat.webhook) etat.joignable = await fetch(`${c.urlSite}/api/stripe`, { method: 'POST', body: '{}' }).then(r => r.status === 400, () => false)
  return etat
}
