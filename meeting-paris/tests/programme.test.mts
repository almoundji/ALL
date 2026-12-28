import test from 'node:test'
import assert from 'node:assert/strict'
import { ENV, banc, panier, place, stock, suivi } from './outils.mts'
import { qrBillet } from '../serveur/securite.mts'
import { lireConfig } from '../serveur/config.mts'
import { confirmer, telephone } from '../serveur/commandes.mts'
import { creerDelegation } from '../serveur/delegations.mts'

const rdv = { nom: 'Rencontre test', texte: 'Texte', jour: '2099-03-02', debut: '10:30', fin: '13:30', lieu: 'Salle B', capacite: 5, actif: false }
async function prepare() {
  const b = await banc(), { cookie } = await b.appel('/session', 'POST', { code: 'demo-admin' })
  const enregistrer = (d: object) => b.appel('/admin/rencontres', 'POST', d, { cookie })
  const { id } = (await enregistrer(rdv)).d
  let client = 0
  const reserver = (n = 1, plus = {}) => b.appel('/reservations', 'POST', { rencontre: id, porteurs: Array(n).fill('Awa Test'), contact: { prenom: 'Awa', nom: 'Test', courriel: `awa${client++}@example.org` }, consentement: true, ...plus })
  return { ...b, cookie, id, enregistrer, reserver }
}

test('un brouillon reste invisible et fermé ; publié, il se réserve même en phase annonce', async () => {
  const { db, appel, id, enregistrer, reserver } = await prepare()
  assert.doesNotMatch(JSON.stringify((await appel('/catalogue')).d), /Rencontre test/)
  assert.equal((await reserver()).statut, 409)
  assert.equal((await appel('/admin/rencontres', 'POST', rdv)).statut, 401)
  await enregistrer({ ...rdv, id, actif: true })
  await db.query(`UPDATE reglages SET valeur = '"annonce"' WHERE cle = 'phase'`)
  assert.match(JSON.stringify((await appel('/catalogue')).d), /Rencontre test/)
  const r = await reserver(2), { id: cmd, auth } = suivi(r.d.url)
  assert.equal(r.statut, 201)
  const c = (await appel(`/commandes/${cmd}`, 'GET', undefined, auth)).d
  assert.deepEqual([c.statut, c.total, c.billets.length, c.billets[0].rencontre.jour], ['payee', 0, 2, '2099-03-02'])
  assert.equal((await enregistrer({ ...rdv, id, actif: true, capacite: 1 })).statut, 409)
})

test('jauge respectée sous affluence, puis annulation par le visiteur', async () => {
  const { db, appel, id, enregistrer, reserver } = await prepare()
  await enregistrer({ ...rdv, id, actif: true })
  assert.equal((await reserver(5)).statut, 400)
  assert.equal((await reserver(1, { consentement: false })).statut, 400)
  const r = await Promise.all(Array.from({ length: 8 }, () => reserver()))
  assert.equal(r.filter(x => x.statut === 201).length, 5)
  const { id: cmd, auth } = suivi(r.find(x => x.statut === 201)!.d.url)
  assert.equal((await appel(`/commandes/${cmd}/annuler`, 'POST', {})).statut, 404)
  assert.equal((await appel(`/commandes/${cmd}/annuler`, 'POST', {}, auth)).statut, 200)
  assert.equal((await appel(`/commandes/${cmd}/annuler`, 'POST', {}, auth)).statut, 409)
  assert.equal((await stock(db, id)).vendu, 4)
})

test('le billet d’un rendez-vous n’ouvre pas le meeting, ni l’inverse ; une commande payée ne s’annule pas', async () => {
  const { db, appel, id, cookie, enregistrer, reserver } = await prepare()
  await enregistrer({ ...rdv, id, actif: true })
  await reserver()
  const s = suivi((await appel('/commandes', 'POST', panier([place()]))).d.url)
  await confirmer(db, s.id, 'p', 2500)
  assert.equal((await appel(`/commandes/${s.id}/annuler`, 'POST', {}, s.auth)).statut, 409)
  const qr = async (p: string) => qrBillet(lireConfig(ENV), (await db.query('SELECT id FROM billets WHERE place = $1', [p])).rows[0].id)
  const scan = async (q: string, pour?: string) => (await appel('/controle', 'POST', { qr: q, pour }, { cookie })).d
  assert.equal((await scan(await qr(id))).resultat, 'autre')
  assert.equal((await scan(await qr('normal'), id)).resultat, 'autre')
  const d = await scan(await qr(id), id)
  assert.deepEqual([d.resultat, d.billets, d.entres], ['valide', 1, 1])
  assert.equal((await scan(await qr('normal'))).resultat, 'valide')
  assert.equal((await appel('/controle', 'GET', undefined, { cookie })).d.entrees.length, 2)
})

test('délégation : demande enregistrée, contrôles, suivi réservé à l’administration', async () => {
  const { db, appel, cookie } = await prepare()
  const d = { genre: 'pays', delegation: 'Section test', ville: 'Dakar', pays: 'Sénégal', personnes: 30, chef: { prenom: 'Awa', nom: 'Test', courriel: 'awa@example.org', telephone: '+221 77 000 00 00' }, hebergement: true, zone: 'banlieue', lits: 20, arrivee: '2099-03-01', depart: '2099-03-03', consentement: true }
  for (const mauvais of [{ personnes: 1 }, { genre: '' }, { pays: 'France' }, { personnes: 501 }, { lits: 31 }, { zone: 'lyon' }, { depart: '2099-03-01' }, { arrivee: '' }, { consentement: false }, { chef: { ...d.chef, telephone: '' } }])
    assert.equal((await appel('/delegations', 'POST', { ...d, ...mauvais })).statut, 400, JSON.stringify(mauvais))
  const { d: { id }, statut } = await appel('/delegations', 'POST', d)
  assert.equal(statut, 201)
  assert.equal((await appel('/delegations', 'POST', { ...d, genre: 'france', pays: '', hebergement: false, zone: '', arrivee: '' })).statut, 201)
  assert.equal((await appel('/admin/delegations')).statut, 401)
  assert.equal((await appel(`/admin/delegations/${id}`, 'PATCH', { statut: 'confirmee' }, { cookie })).statut, 200)
  const pf = { nom: 'Modou Test', ville: 'Lyon', telephone: '0600000000', courriel: 'modou@example.org' }
  assert.equal((await appel('/admin/points-focaux', 'POST', pf)).statut, 401)
  assert.equal((await appel('/admin/points-focaux', 'POST', { ...pf, ville: '' }, { cookie })).statut, 400)
  assert.equal((await appel('/admin/points-focaux', 'POST', pf, { cookie })).statut, 200)
  const lire = async () => (await appel('/admin/delegations', 'GET', undefined, { cookie })).d
  const { delegations: l, points } = await lire(), point = points[0].id
  assert.deepEqual(l.map((x: any) => x.pays), ['France', 'Sénégal'])
  assert.equal((await appel(`/admin/delegations/${id}`, 'PATCH', { statut: 'en_cours', point: 'PF-RIEN' }, { cookie })).statut, 404)
  assert.equal((await appel(`/admin/delegations/${id}`, 'PATCH', { statut: 'confirmee', point }, { cookie })).statut, 200)
  assert.equal((await lire()).delegations[1].point_focal, point)
  assert.match((await appel('/admin/export/delegations', 'GET', undefined, { cookie })).d, /Modou Test/)
  await appel('/admin/points-focaux', 'POST', { ...pf, nom: 'Guide un', autresPays: true }, { cookie })
  await appel('/admin/points-focaux', 'POST', { ...pf, nom: 'Guide deux', autresPays: true }, { cookie })
  const guides = (await lire()).points.filter((p: any) => p.autres_pays)
  assert.deepEqual(guides.map((p: any) => p.nom), ['Guide deux'])
  assert.equal((await db.query('SELECT count(*)::int AS n FROM delegations WHERE zone IS NULL')).rows[0].n, 1)
  await db.query('DELETE FROM delegations WHERE id <> $1', [id])
  await creerDelegation(db, d); await creerDelegation(db, { ...d, genre: 'france' })
  const suite = (await lire()).delegations.filter((x: any) => x.id !== id)
  assert.deepEqual(suite.map((x: any) => [x.genre, x.point_focal]), [['france', null], ['pays', guides[0].id]])
  assert.equal((await appel(`/admin/points-focaux/${point}`, 'DELETE', undefined, { cookie })).statut, 200)
  assert.equal((await lire()).delegations.find((x: any) => x.id === id).point_focal, null)
  assert.deepEqual([l.length, l.find((x: any) => x.id === id).statut, l.find((x: any) => x.id === id).arrivee], [2, 'confirmee', '2099-03-01'])
  assert.match((await appel('/admin/export/delegations', 'GET', undefined, { cookie })).d, /Section test/)
})

test('rendez-vous : 4 places par adresse e-mail, même en rafale ; date passée refusée et masquée', async () => {
  const { appel, id, enregistrer, reserver } = await prepare()
  await enregistrer({ ...rdv, id, actif: true, capacite: 50 })
  const contact = { prenom: 'Awa', nom: 'Test', courriel: 'meme@example.org' }
  const r = await Promise.all([1, 2, 3, 4].map(() => reserver(2, { contact })))
  assert.deepEqual(r.map(x => x.statut).sort(), [201, 201, 409, 409])
  await enregistrer({ ...rdv, id, actif: true, capacite: 50, jour: '2020-01-01' })
  assert.equal((await reserver()).statut, 409)
  assert.doesNotMatch(JSON.stringify((await appel('/catalogue')).d), /Rencontre test/)
})

test('délégation : effacement, modification partielle, dates et caractères invalides', async () => {
  const { appel, cookie, db } = await prepare()
  const d = { genre: 'pays', delegation: 'Groupe', ville: 'Dakar', pays: 'Sénégal', personnes: 5, chef: { prenom: 'A', nom: 'B', courriel: 'a@example.org', telephone: '0600000000' }, hebergement: true, zone: 'paris', lits: 5, arrivee: '2099-03-01', depart: '2099-03-03', consentement: true }
  for (const m of [{ arrivee: '2099-02-30' }, { arrivee: '2020-01-01' }, { ville: 'Da\u0000kar' }]) assert.equal((await appel('/delegations', 'POST', { ...d, ...m })).statut, 400)
  const { id } = (await appel('/delegations', 'POST', d)).d
  const pf = (nom: string) => appel('/admin/points-focaux', 'POST', { nom, ville: 'Lyon', telephone: '0600000000', courriel: 'm@example.org', autresPays: true }, { cookie })
  assert.deepEqual((await Promise.all(['Un un', 'Deux', 'Trois'].map(pf))).map(r => r.statut), [200, 200, 200])
  await appel(`/admin/delegations/${id}`, 'PATCH', { statut: 'en_cours' }, { cookie })
  const { rows: [x] } = await db.query('SELECT statut, point_focal FROM delegations')
  assert.equal(x.statut, 'en_cours'); assert.ok(x.point_focal)
  assert.equal((await appel('/admin/delegations/DEL-RIEN', 'PATCH', { statut: 'en_cours' }, { cookie })).statut, 404)
  assert.equal((await appel(`/admin/delegations/${id}`, 'DELETE')).statut, 401)
  assert.equal((await appel(`/admin/delegations/${id}`, 'DELETE', undefined, { cookie })).statut, 200)
  assert.equal((await db.query('SELECT 1 FROM delegations')).rows.length, 0)
})

test('téléphone : indicatif +33 par défaut, format international, numéros invalides refusés', () => {
  for (const [v, n] of [['06 12 34 56 78', '+33612345678'], ['0033612345678', '+33612345678'], ['+221 77 000 00 00', '+221770000000'], ['+39 06 1234 5678', '+390612345678']]) assert.equal(telephone(v), n)
  for (const v of ['', '12', '+33 6 12', '+330612345678', 'abcdefgh', '612345678', '+1234567890123456']) assert.throws(() => telephone(v), /téléphone/)
})
