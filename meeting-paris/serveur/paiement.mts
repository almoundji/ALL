import Stripe from 'stripe'
import type { Base } from './db.mts'
import type { Config } from './config.mts'
import { confirmer, liberer, rembourser } from './commandes.mts'

const client = (c: Config) => new Stripe(c.stripeCle, { httpClient: Stripe.createFetchHttpClient() })

export async function ouvrirPaiement(c: Config, db: Base, cmd: Awaited<ReturnType<typeof import('./commandes.mts').creerCommande>>) {
  const suivi = `#${cmd.id}.${cmd.jeton}`
  if (c.demo) return `/paiement-demo${suivi}`
  const article = (nom: string, prix: number, quantity: number, description?: string) => ({
    quantity, price_data: { currency: 'eur', unit_amount: prix, product_data: { name: nom, ...(description && { description }) } },
  })
  try {
    const s = await client(c).checkout.sessions.create({
      mode: 'payment', locale: 'fr', customer_email: cmd.courriel, client_reference_id: cmd.id,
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
export async function traiterWebhook(c: Config, db: Base, corps: string, signature: string) {
  const ev = await client(c).webhooks.constructEventAsync(corps, signature, c.stripeWebhook)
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
