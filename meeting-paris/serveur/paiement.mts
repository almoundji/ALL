import Stripe from 'stripe'
import type { Base } from './db.mts'
import type { Config } from './config.mts'
import { empreinteCle } from './securite.mts'
import { confirmer, liberer, rembourser, suspendre } from './commandes.mts'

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

const ident = (x: string | { id: string }) => typeof x === 'string' ? x : x.id
async function siRemboursee(db: Base, ch: Stripe.Charge) {
  if (!ch.refunded || !ch.payment_intent) return false
  await rembourser(db, ident(ch.payment_intent), ch.metadata?.commande || null)
  return true
}

async function siPayee(db: Base, s: Stripe.Checkout.Session) {
  if (s.payment_status === 'unpaid' || !s.payment_status || !s.client_reference_id) return null // « no_payment_required » : total de 0 €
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
      await siRemboursee(db, ev.data.object)
      return null
    case 'charge.dispute.created':
    case 'charge.dispute.closed':
      if (ev.data.object.payment_intent) await suspendre(db, ident(ev.data.object.payment_intent), ev.data.object.status !== 'won' && ev.data.object.status !== 'warning_closed')
      return null
  }
  return null
}

/** Filet de sécurité au retour du client, si le webhook tarde. */
export async function verifierPaiement(c: Config, db: Base, session: string) {
  const s = await client(c).checkout.sessions.retrieve(session, { expand: ['payment_intent.latest_charge'] })
  const pi = s.payment_intent
  if (pi && typeof pi !== 'string') {
    if (pi.latest_charge && typeof pi.latest_charge !== 'string' && await siRemboursee(db, { ...pi.latest_charge, payment_intent: pi.id, metadata: { commande: s.client_reference_id || '' } } as Stripe.Charge)) return null
    s.payment_intent = pi.id
  }
  return siPayee(db, s)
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
  // Remboursements faits dans Stripe dont la notification s'est perdue.
  try {
    const { data } = await client(c).refunds.list({ limit: 100, created: { gte: Math.floor(Date.now() / 1000) - 3 * 86400 }, expand: ['data.charge'] })
    for (const r of data) if (r.charge && typeof r.charge !== 'string') await siRemboursee(db, r.charge)
  } catch (e) { console.error('remboursements', (e as Error).message) }
  return payees
}

// --- Notifications (webhook) : créées depuis /admin, secret conservé en base ---
const EVENEMENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
  'checkout.session.expired', 'charge.refunded', 'charge.dispute.created', 'charge.dispute.closed'] as const
type Webhook = { id: string; secret: string; cle: string }
/** Empreinte de la clé : un webhook créé avec une autre clé (test ou production) n'est pas réutilisé. */
const empreinte = (c: Config) => empreinteCle(c.stripeCle)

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
  if (!c.stripeCle) return { cle: false, refus: c.stripeRefus }
  const etat = { cle: true, test: c.stripeTest, valide: true, erreur: '', compte: '', webhook: !!await secretWebhook(c, db), joignable: false }
  try { await client(c).checkout.sessions.list({ limit: 1 }) }
  catch (e) { etat.valide = false; etat.erreur = (e as Error).message }
  // Nom du compte qui encaisse ; une clé restreinte peut ne pas avoir le droit de le lire.
  if (etat.valide) etat.compte = await client(c).accounts.retrieveCurrent().then(a => a.business_profile?.name || a.settings?.dashboard?.display_name || a.email || '', () => '')
  // Sans signature, notre propre adresse doit répondre 400. Un 401 signale la protection par mot de passe de Netlify.
  if (etat.webhook) etat.joignable = await fetch(`${c.urlSite}/api/stripe`, { method: 'POST', body: '{}' }).then(r => r.status === 400, () => false)
  return etat
}
