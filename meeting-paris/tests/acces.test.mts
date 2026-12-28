import test from 'node:test'
import assert from 'node:assert/strict'
import Stripe from 'stripe'
import { ENV, banc, panier, place, stock, suivi } from './outils.mts'
import { qrBillet } from '../serveur/securite.mts'
import { lireConfig } from '../serveur/config.mts'
import { confirmer } from '../serveur/commandes.mts'

const cfg = lireConfig(ENV)

test('contrôle : un billet n’entre qu’une fois, les faux sont rejetés', async () => {
  const { db, appel } = await banc()
  const { id } = suivi((await appel('/commandes', 'POST', panier([place()]))).d.url)
  await confirmer(db, id, 'p', 2500)
  const billet = (await db.query('SELECT id FROM billets')).rows[0].id, qr = qrBillet(cfg, billet)
  assert.equal((await appel('/controle', 'POST', { qr })).statut, 401)
  const { cookie } = await appel('/session', 'POST', { code: 'demo-entree' })
  const scan = async (q: string) => (await appel('/controle', 'POST', { qr: q }, { cookie })).d.resultat
  assert.deepEqual((await Promise.all([scan(qr), scan(qr)])).sort(), ['deja', 'valide'])
  assert.equal(await scan(qr.slice(0, -1) + (qr.endsWith('A') ? 'B' : 'A')), 'faux')
  assert.equal(await scan(`MP1.${billet}`), 'faux')
  assert.equal((await appel('/admin/synthese', 'GET', undefined, { cookie })).statut, 401)
})

test('administration : prix, stock, export protégé des formules', async () => {
  const { db, appel } = await banc()
  const { cookie } = await appel('/session', 'POST', { code: 'demo-admin' })
  assert.equal((await appel('/admin/synthese')).statut, 401)
  assert.equal((await appel('/admin/export/commandes')).statut, 401)
  assert.equal((await appel('/admin/articles/normal', 'PATCH', { prix: 3000, actif: true }, { cookie })).statut, 200)
  const { id } = suivi((await appel('/commandes', 'POST', panier([place({ porteurs: ['=1+1'] })]))).d.url)
  await confirmer(db, id, 'p', 3000)
  assert.equal((await appel('/admin/stocks/normal', 'PATCH', { capacite: 0 }, { cookie })).statut, 409)
  assert.equal((await appel('/admin/synthese', 'GET', undefined, { cookie })).d.ventes.total, 3000)
  assert.equal((await appel('/admin/commandes?q=awa', 'GET', undefined, { cookie })).d.length, 1)
  assert.match((await appel('/admin/export/billets', 'GET', undefined, { cookie })).d, /"'=1\+1"/)
  assert.match((await appel('/admin/export/commandes', 'GET', undefined, { cookie })).d, /30\.00/)
  assert.equal((await appel('/admin/reglages', 'PATCH', { phase: 'ouverte', date: '2099-03-01T18:00', lieu: 'Salle', adresse: '', fraisPort: 500 }, { cookie })).statut, 200)
  assert.equal((await appel('/catalogue')).d.evenement.lieu, 'Salle')
  const dater = async (date: string) => (await appel('/admin/reglages', 'PATCH', { phase: 'ouverte', date, lieu: '', adresse: '', fraisPort: 500 }, { cookie })).statut
  assert.deepEqual([await dater('2099-03-01'), await dater('2099-02-30'), await dater('demain')], [200, 400, 400])
  assert.equal((await dater('2099-03-01')) && (await appel('/catalogue')).d.evenement.date, '2099-03-01')
  assert.equal((await appel('/session', 'POST', { code: 'demo-admin' }, { origin: 'https://ailleurs.example' })).statut, 403)
})

test('lien du live : https seulement, publié au catalogue', async () => {
  const { appel } = await banc(), { cookie } = await appel('/session', 'POST', { code: 'demo-admin' })
  const regler = async (live: string) => (await appel('/admin/reglages', 'PATCH', { phase: 'ouverte', date: '2099-03-01T15:00', live, fraisPort: 0 }, { cookie })).statut
  assert.deepEqual([await regler('javascript:alert(1)'), await regler('live'), await regler('https://youtu.be/abcdefghijk')], [400, 400, 200])
  assert.equal((await appel('/catalogue')).d.evenement.live, 'https://youtu.be/abcdefghijk')
})

test('connexion limitée par adresse', async () => {
  const { appel } = await banc()
  const ip = { 'x-nf-client-connection-ip': '1.2.3.4' }
  const s = []
  for (let i = 0; i < 11; i++) s.push((await appel('/session', 'POST', { code: 'non' }, ip)).statut)
  assert.deepEqual([s[9], s[10]], [401, 429])
})

test('webhook Stripe : signature exigée, paiement puis remboursement', async () => {
  const { db, appel } = await banc()
  const { id } = suivi((await appel('/commandes', 'POST', panier([place()]))).d.url)
  // Même base, serveur configuré avec Stripe.
  const { creerApp } = await import('../serveur/app.mts')
  const secret = 'whsec_test', app = creerApp(db, { ...cfg, demo: false, stripeCle: 'sk_test_x', stripeWebhook: secret, resendCle: '' })
  const envoyer = async (type: string, object: object, s = secret) => {
    const payload = JSON.stringify({ id: 'evt', object: 'event', type, data: { object } })
    const sig = Stripe.webhooks.generateTestHeaderString({ payload, secret: s })
    return (await app.request('/api/stripe', { method: 'POST', body: payload, headers: { 'stripe-signature': sig } })).status
  }
  const session = { client_reference_id: id, payment_status: 'paid', payment_intent: 'pi_1', amount_total: 2500 }
  assert.equal(await envoyer('checkout.session.completed', session, 'whsec_faux'), 400)
  assert.equal(await envoyer('checkout.session.completed', { ...session, payment_status: 'unpaid' }), 200)
  assert.equal((await stock(db, 'normal')).vendu, 0)
  assert.equal(await envoyer('checkout.session.completed', session), 200)
  assert.equal(await envoyer('checkout.session.completed', session), 200)
  assert.equal(await envoyer('checkout.session.expired', session), 200)
  assert.deepEqual(await stock(db, 'normal'), { capacite: 3000, reserve: 0, vendu: 1 })
  assert.equal(await envoyer('charge.refunded', { refunded: true, payment_intent: 'pi_1' }), 200)
  assert.equal((await stock(db, 'normal')).vendu, 0)
  assert.equal((await db.query('SELECT annule FROM billets')).rows[0].annule, true)
})

test('sessions : déconnexion et changement de mot de passe les ferment ; les réussites ne bloquent pas l’équipe', async () => {
  const { db, appel } = await banc(), ip = { 'x-nf-client-connection-ip': '5.5.5.5' }
  for (let i = 0; i < 15; i++) assert.equal((await appel('/session', 'POST', { code: 'demo-entree' }, ip)).statut, 200)
  const { cookie } = await appel('/session', 'POST', { code: 'demo-admin' })
  const autre = (await appel('/session', 'POST', { code: 'demo-admin' })).cookie
  const statut = async (k: string) => (await appel('/admin/delegations', 'GET', undefined, { cookie: k })).statut
  assert.equal(await statut(cookie), 200)
  await appel('/session', 'DELETE', undefined, { cookie })
  assert.deepEqual([await statut(cookie), await statut(autre)], [401, 200])
  const { creerApp } = await import('../serveur/app.mts')
  const neuf = creerApp(db, { ...cfg, adminMotDePasse: 'nouveau' })
  assert.equal((await neuf.request('/api/admin/delegations', { headers: { cookie: autre } })).status, 401)
  assert.equal((await appel('/session', 'POST', { code: 'demo-admin' }, { origin: 'null' })).statut, 403)
})

test('en-tête Cloudflare ignoré sans le secret', async () => {
  const { appel } = await banc({ CLOUDFLARE_SECRET: 'x' })
  const essai = async (i: number, plus = {}) => (await appel('/session', 'POST', { code: 'non' }, { 'x-nf-client-connection-ip': '6.6.6.6', 'cf-connecting-ip': `7.7.7.${i}`, ...plus })).statut
  for (let i = 0; i < 10; i++) await essai(i)
  assert.equal(await essai(11), 429)
  assert.equal(await essai(12, { 'x-secret-cloudflare': 'x' }), 401)
})
