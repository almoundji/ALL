import test from 'node:test'
import assert from 'node:assert/strict'
import Stripe from 'stripe'
import { ENV, banc, panier, place, suivi } from './outils.mts'
import { lireConfig, manquants } from '../serveur/config.mts'
import { menage } from '../serveur/app.mts'

/** Faux serveur Stripe : intercepte les appels du SDK. */
function fauxStripe(t: any) {
  const appels: { methode: string; chemin: string; d: URLSearchParams }[] = [], payees = new Set<string>()
  const sessions = new Map<string, any>()
  const vrai = globalThis.fetch
  t.after(() => { globalThis.fetch = vrai })
  globalThis.fetch = (async (u: any, o: any = {}) => {
    const url = new URL(String(u))
    if (url.host !== 'api.stripe.com') return new Response('{}', { status: 401 })
    const d = new URLSearchParams(o.body ? String(o.body) : ''), methode = o.method ?? 'GET'
    appels.push({ methode, chemin: url.pathname, d })
    if (url.pathname === '/v1/checkout/sessions' && methode === 'POST') {
      const id = `cs_${sessions.size + 1}`
      let total = 0
      for (let i = 0; d.has(`line_items[${i}][quantity]`); i++) total += Number(d.get(`line_items[${i}][quantity]`)) * Number(d.get(`line_items[${i}][price_data][unit_amount]`))
      const s = { id, object: 'checkout.session', url: `https://checkout.stripe.com/${id}`, client_reference_id: d.get('client_reference_id'), amount_total: total, payment_intent: `pi_${id}`, succes: d.get('success_url') }
      sessions.set(id, s)
      return Response.json(s)
    }
    if (url.pathname.startsWith('/v1/checkout/sessions/')) {
      const s = sessions.get(url.pathname.split('/').pop()!)
      return Response.json({ ...s, payment_status: payees.has(s.id) ? 'paid' : 'unpaid' })
    }
    if (url.pathname === '/v1/webhook_endpoints') return Response.json({ id: 'we_1', secret: 'whsec_cree' })
    return Response.json({ object: 'list', data: [] })
  }) as typeof fetch
  return { appels, payees, sessions }
}
const CLE = { STRIPE_SECRET_KEY: 'sk_test_x' }

test('Stripe en mode test : montant exact, billet émis au retour de l’acheteur', async t => {
  const s = fauxStripe(t), { appel } = await banc(CLE)
  const r = await appel('/commandes', 'POST', panier([place({ pack: 'pack-supporter', taille: 'M' }), { genre: 'produit', produit: 'mug', quantite: 2 }],
    { livraison: 'domicile', adresse: { rue: '1 rue de Test', cp: '75001', ville: 'Paris' } }))
  assert.equal(r.d.url, 'https://checkout.stripe.com/cs_1')
  const ses = s.sessions.get('cs_1'), { id, auth } = suivi(ses.succes)
  assert.equal(ses.amount_total, 4500 + 2400 + 690)
  const lire = async () => (await appel(`/commandes/${id}`, 'GET', undefined, auth)).d
  assert.equal((await lire()).statut, 'en_attente')
  assert.equal((await appel(`/commandes/${id}/demo`, 'POST', { reussi: true }, auth)).statut, 404) // pas de contournement
  s.payees.add('cs_1')
  const c = await lire()
  assert.equal(c.statut, 'payee')
  assert.equal(c.billets.length, 1)
})

test('acheteur parti et notification perdue : le ménage retrouve le paiement', async t => {
  const s = fauxStripe(t), { db, appel } = await banc(CLE)
  await appel('/commandes', 'POST', panier([place()]))
  await appel('/commandes', 'POST', panier([place()]))
  s.payees.add('cs_1')
  await db.query(`UPDATE commandes SET cree_le = now() - interval '40 minutes', expire_le = now() - interval '5 minutes'`)
  await menage(db, lireConfig({ ...ENV, ...CLE }))
  const { rows } = await db.query('SELECT session_stripe, statut FROM commandes ORDER BY session_stripe')
  assert.deepEqual(rows.map(r => r.statut), ['payee', 'expiree'])
  assert.equal((await db.query('SELECT count(*)::int AS n FROM billets')).rows[0].n, 1)
})

test('notifications activées depuis l’administration, secret jamais exposé', async t => {
  fauxStripe(t)
  const { db, appel } = await banc(CLE)
  const { cookie } = await appel('/session', 'POST', { code: 'demo-admin' })
  assert.equal((await appel('/admin/stripe', 'POST', {})).statut, 401)
  assert.equal((await appel('/stripe', 'POST', '{}')).statut, 404)
  const r = await appel('/admin/stripe', 'POST', {}, { cookie })
  assert.deepEqual([r.d.webhook, r.d.joignable, r.d.test], [true, false, true])
  for (const u of ['/catalogue', '/admin/synthese', '/admin/stripe']) assert.doesNotMatch(JSON.stringify((await appel(u, 'GET', undefined, { cookie })).d), /whsec/)
  await appel('/commandes', 'POST', panier([place()]))
  const id = (await db.query('SELECT id FROM commandes')).rows[0].id
  const payload = JSON.stringify({ id: 'evt', object: 'event', type: 'checkout.session.completed', data: { object: { client_reference_id: id, payment_status: 'paid', payment_intent: 'pi', amount_total: 2500 } } })
  const envoyer = (secret: string) => appel('/stripe', 'POST', payload, { 'stripe-signature': Stripe.webhooks.generateTestHeaderString({ payload, secret }) })
  assert.equal((await envoyer('whsec_autre')).statut, 400)
  assert.equal((await envoyer('whsec_cree')).statut, 200)
  assert.equal((await db.query('SELECT statut FROM commandes')).rows[0].statut, 'payee')
})

test('clés : production ignorée en démonstration, test refusée en vente réelle', () => {
  assert.equal(lireConfig({ ...ENV, STRIPE_SECRET_KEY: 'sk_live_x' }).stripeCle, '')
  assert.equal(lireConfig({ ...ENV, ...CLE }).stripeCle, 'sk_test_x')
  assert.ok(manquants(lireConfig({ ...ENV, ...CLE, MODE_DEMO: '' })).some(m => m.includes('clé de test')))
  assert.ok(!manquants(lireConfig({ ...ENV, MODE_DEMO: '', STRIPE_SECRET_KEY: 'sk_live_x' })).some(m => m.startsWith('STRIPE')))
})

test('clé Stripe inutilisable : raison donnée, clé jamais révélée', async () => {
  for (const [cle, refus] of [['', 'absente'], ['pk_test_x', 'publique'], ['sk_live_x', 'reelle'], ['abc', 'format']]) {
    const { appel } = await banc({ STRIPE_SECRET_KEY: cle }), { cookie } = await appel('/session', 'POST', { code: 'demo-admin' })
    assert.deepEqual((await appel('/admin/stripe', 'GET', undefined, { cookie })).d, { cle: false, refus })
  }
  assert.equal(lireConfig({ ...ENV, STRIPE_SECRET_KEY: ' sk_test_x\n' }).stripeCle, 'sk_test_x')
})
