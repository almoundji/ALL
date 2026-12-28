import test from 'node:test'
import assert from 'node:assert/strict'
import { banc, panier, place, suivi } from './outils.mts'
import { confirmer, rembourser } from '../serveur/commandes.mts'

test('suivi des ventes : périodes à l’heure de Paris, répartition, remboursements exclus', async () => {
  const { db, appel } = await banc(), { cookie } = await appel('/session', 'POST', { code: 'demo-admin' })
  const lire = async (jours: number) => (await appel(`/admin/ventes?jours=${jours}`, 'GET', undefined, { cookie })).d
  const vendre = async (p: unknown, ilYa: string, paiement: string) => {
    const { id } = suivi((await appel('/commandes', 'POST', p)).d.url)
    const { rows: [c] } = await db.query('SELECT total FROM commandes WHERE id = $1', [id])
    await confirmer(db, id, paiement, c.total)
    await db.query(`UPDATE commandes SET payee_le = now() - $2::interval WHERE id = $1`, [id, ilYa])
    return id
  }
  const vide = await lire(0)
  assert.deepEqual([vide.total, vide.jours.length, vide.precedent], [0, 1, null])
  await vendre(panier([place({ pack: 'pack-supporter', taille: 'M', quantite: 2, porteurs: ['Awa Un', 'Awa Deux'] }), { genre: 'produit', produit: 'mug', quantite: 3 }],
    { livraison: 'domicile', adresse: { rue: '1 rue de Test', cp: '75001', ville: 'Paris' } }), '0 days', 'p1') // 9000 + 3600 + 690
  await vendre(panier([place({ place: 'vip' })]), '10 days', 'p2')
  await vendre(panier([place()]), '0 days', 'p3')
  await rembourser(db, 'p3')
  await appel('/commandes', 'POST', panier([place()])) // jamais payée
  const s = await lire(7), t = await lire(30), tout = await lire(0)
  assert.deepEqual([s.total, s.commandes, s.billets, s.precedent, s.jours.length], [13290, 1, 2, 10000, 7])
  assert.deepEqual([s.totalBilletterie, s.totalBoutique, s.port, s.remboursees, s.rembourse, s.enPaiement], [9000, 3600, 690, 1, 2500, 1])
  assert.equal(s.totalBilletterie + s.totalBoutique + s.port, s.total)
  assert.deepEqual(s.boutique, [{ nom: 'Mug', quantite: 3, montant: 3600 }])
  assert.deepEqual([t.total, t.billets, t.jours.length, tout.jours.length, tout.total], [23290, 3, 30, 11, 23290])
  assert.equal(t.tarifs.find((x: any) => x.nom === 'VIP').quantite, 1)
  assert.equal(t.packs.reduce((n: number, x: any) => n + x.montant, 0), t.totalBilletterie)
  // Pays (début du numéro seulement), délégations et rendez-vous.
  await vendre(panier([place()], { contact: { prenom: 'A', nom: 'B', courriel: 'tel@example.org', telephone: '+221 77 000 00 00' } }), '1 day', 'p4')
  const g = { genre: 'pays', delegation: 'Groupe', ville: 'Dakar', pays: 'Sénégal', personnes: 20, chef: { prenom: 'A', nom: 'B', courriel: 'a@example.org', telephone: '+221770000000' }, hebergement: true, zone: 'paris', lits: 5, arrivee: '2099-03-01', depart: '2099-03-03', consentement: true }
  assert.equal((await appel('/delegations', 'POST', g)).statut, 201)
  const v = await lire(7)
  assert.deepEqual(v.indicatifs.find((x: any) => x.debut), { debut: '+2217', quantite: 1, montant: 2500 })
  assert.deepEqual(v.delegations, [{ genre: 'pays', pays: 'Sénégal', delegation: 'Groupe', ville: 'Dakar', personnes: 20, lits: 5, zone: 'paris', statut: 'nouvelle', suivie: false }])
  assert.deepEqual(v.rencontres, [])
  // 23 h 30 UTC le 14 janvier : déjà le 15 à Paris.
  await db.query(`UPDATE commandes SET payee_le = '2026-01-14T23:30:00Z' WHERE paiement = 'p2'`)
  assert.equal((await lire(0)).debut, '2026-01-15')
})

test('suivi des ventes : administrateur seulement, période connue', async () => {
  const { appel } = await banc()
  assert.equal((await appel('/admin/ventes')).statut, 401)
  const { cookie } = await appel('/session', 'POST', { code: 'demo-admin' })
  assert.equal((await appel('/admin/ventes?jours=5', 'GET', undefined, { cookie })).statut, 400)
})
