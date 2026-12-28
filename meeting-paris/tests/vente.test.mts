import test from 'node:test'
import assert from 'node:assert/strict'
import { ENV, banc, panier, place, stock, suivi } from './outils.mts'
import { confirmer, liberer, rembourser, suspendre } from '../serveur/commandes.mts'
import { menage } from '../serveur/app.mts'
import { lireConfig } from '../serveur/config.mts'

test('commande avec pack : prix du serveur, stock, billets émis une seule fois', async () => {
  const { db, appel } = await banc()
  const r = await appel('/commandes', 'POST', panier([
    place({ pack: 'pack-patriote', taille: 'L', quantite: 2, porteurs: ['Awa Test', 'Modou Test'], prix: 1 }),
    { genre: 'produit', produit: 'mug', quantite: 3, prix: 0 }],
    { livraison: 'domicile', adresse: { rue: '1 rue de Test', cp: '75001', ville: 'Paris' }, total: 1 }))
  assert.equal(r.statut, 201)
  const { id, auth } = suivi(r.d.url)
  let c = (await appel(`/commandes/${id}`, 'GET', undefined, auth)).d
  assert.equal(c.total, 2 * (2500 + 4500) + 3 * 1200 + 690)
  assert.equal(c.billets.length, 0)
  assert.deepEqual(await stock(db, 'tshirt:L'), { capacite: 400, reserve: 2, vendu: 0 })
  await Promise.all([1, 2, 3].map(() => confirmer(db, id, 'p', c.total)))
  c = (await appel(`/commandes/${id}`, 'GET', undefined, auth)).d
  assert.equal(c.statut, 'payee')
  assert.equal(c.billets.length, 2)
  assert.match(c.billets[0].qr, /<svg/)
  assert.deepEqual(await stock(db, 'tshirt:L'), { capacite: 400, reserve: 0, vendu: 2 })
  assert.equal((await appel(`/commandes/${id}`, 'GET', undefined, { authorization: 'Bearer faux' })).statut, 404)
})

test('pas de survente : 12 acheteurs simultanés pour 5 places', async () => {
  const { db, appel } = await banc()
  await db.query(`UPDATE stocks SET capacite = 5 WHERE sku = 'normal'`)
  const r = await Promise.all(Array.from({ length: 12 }, () => appel('/commandes', 'POST', panier([place()]))))
  assert.equal(r.filter(x => x.statut === 201).length, 5)
  assert.equal(r.filter(x => x.statut === 409).length, 7)
})

test('rupture partielle : aucune réservation ne subsiste', async () => {
  const { db, appel } = await banc()
  await db.query(`UPDATE stocks SET capacite = 0 WHERE sku = 'tshirt:M'`)
  assert.equal((await appel('/commandes', 'POST', panier([place({ pack: 'pack-supporter', taille: 'M' })]))).statut, 409)
  assert.equal((await stock(db, 'normal')).reserve, 0)
  assert.equal((await stock(db, 'bracelet')).reserve, 0)
})

test('paniers invalides refusés', async () => {
  const { appel } = await banc()
  for (const [nom, p] of Object.entries({
    vide: panier([]), negatif: panier([place({ quantite: -1 })]), decimal: panier([place({ quantite: 1.5 })]),
    trop: panier([place({ quantite: 4, porteurs: ['aa', 'bb', 'cc', 'dd'] }), place({ place: 'vip', quantite: 3, porteurs: ['aa', 'bb', 'cc'] })]),
    sansPorteur: panier([place({ porteurs: [] })]), sansTaille: panier([place({ pack: 'pack-supporter' })]),
    packCommePlace: panier([place({ place: 'pack-simple' })]), sansAccord: panier([place()], { consentement: false }),
    sansCgv: panier([place()], { cgv: false }), courriel: panier([place()], { contact: { prenom: 'A', nom: 'B', courriel: 'x' } }),
    adresse: panier([{ genre: 'produit', produit: 'mug', quantite: 1 }], { livraison: 'domicile' }),
  })) {
    const s = (await appel('/commandes', 'POST', p)).statut
    assert.ok(s === 400 || s === 409, `${nom} : ${s}`)
  }
  assert.equal((await appel('/commandes', 'POST', panier([{ genre: 'produit', produit: 'tshirt', taille: 'XXXL', quantite: 1 }]))).statut, 409)
})

test('expiration : stock rendu, paiement tardif honoré, surbooking signalé', async () => {
  const { db, appel } = await banc()
  await db.query(`UPDATE stocks SET capacite = 1 WHERE sku = 'vip'`)
  const acheter = async () => suivi((await appel('/commandes', 'POST', panier([place({ place: 'vip' })]))).d.url).id
  const a = await acheter()
  await db.query(`UPDATE commandes SET expire_le = now() - interval '1 minute'`)
  const b = await acheter() // libère d'abord la place de a
  await liberer(db, a) // sans effet la deuxième fois
  assert.deepEqual(await stock(db, 'vip'), { capacite: 1, reserve: 1, vendu: 0 })
  await confirmer(db, b, 'pb', 10000)
  await confirmer(db, a, 'pa', 10000)
  const { rows } = await db.query('SELECT id, statut, surbooking FROM commandes')
  assert.deepEqual(rows.find(r => r.id === a), { id: a, statut: 'payee', surbooking: true })
  await assert.rejects(confirmer(db, 'MP-INCONNUE', 'x', 1))
  await menage(db, lireConfig(ENV))
})

test('montant payé différent du total : rien n’est émis', async () => {
  const { db, appel } = await banc()
  const { id } = suivi((await appel('/commandes', 'POST', panier([place()]))).d.url)
  await assert.rejects(confirmer(db, id, 'p', 1), /montant inattendu/)
  assert.equal((await db.query('SELECT count(*)::int AS n FROM billets')).rows[0].n, 0)
})

test('phase annonce : vente fermée, inscription ouverte et sans doublon', async () => {
  const { db, appel } = await banc()
  await db.query(`UPDATE reglages SET valeur = '"annonce"' WHERE cle = 'phase'`)
  assert.equal((await appel('/commandes', 'POST', panier([place()]))).statut, 409)
  const i = { prenom: 'Awa', courriel: 'Awa@Example.org', consentement: true }
  assert.equal((await appel('/inscription', 'POST', i)).statut, 200)
  assert.equal((await appel('/inscription', 'POST', i)).statut, 200)
  assert.equal((await appel('/inscription', 'POST', { ...i, consentement: false })).statut, 400)
  assert.equal((await db.query('SELECT count(*)::int AS n FROM inscrits')).rows[0].n, 1)
})

test('hors démo, la vente reste bloquée tant que des réglages manquent', async () => {
  const { appel } = await banc({ MODE_DEMO: '', ADMIN_MOT_DE_PASSE: '', CONTROLE_CODE: '' })
  assert.equal((await appel('/commandes', 'POST', panier([place()]))).statut, 503)
  assert.equal((await appel('/session', 'POST', { code: '' })).statut, 401)
  assert.equal((await appel('/session', 'POST', { code: 'demo-admin' })).statut, 401)
  assert.equal((await appel('/commandes/x/demo', 'POST', { reussi: true })).statut, 404)
})

test('stock : impossible de le bloquer en découpant les lignes ou en multipliant les commandes impayées', async () => {
  const { appel } = await banc(), mug = (n: number) => ({ genre: 'produit', produit: 'mug', quantite: n })
  assert.equal((await appel('/commandes', 'POST', panier([mug(10), mug(1)]))).statut, 400)
  const contact = { prenom: 'A', nom: 'B', courriel: 'meme@example.org' }
  const r = await Promise.all([1, 2, 3, 4, 5].map(() => appel('/commandes', 'POST', panier([mug(1)], { contact }))))
  assert.deepEqual(r.map(x => x.statut).sort(), [201, 201, 201, 429, 429])
})

test('remboursement signalé avant le paiement : aucun billet, stock rendu ; litige : billets suspendus puis rétablis', async () => {
  const { db, appel } = await banc()
  const a = suivi((await appel('/commandes', 'POST', panier([place()]))).d.url).id
  await rembourser(db, 'pi_a', a)
  assert.equal(await confirmer(db, a, 'pi_a', 2500), false)
  assert.equal((await db.query('SELECT 1 FROM billets')).rows.length, 0)
  const s = await stock(db, 'normal'); assert.deepEqual([s.reserve, s.vendu], [0, 0])
  const b = suivi((await appel('/commandes', 'POST', panier([place()]))).d.url).id
  await confirmer(db, b, 'pi_b', 2500)
  const annule = async () => (await db.query('SELECT annule FROM billets')).rows[0].annule
  await suspendre(db, 'pi_b', true); assert.equal(await annule(), true)
  await suspendre(db, 'pi_b', false); assert.equal(await annule(), false)
})
