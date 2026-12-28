import type { Base } from './db.mts'
import { courrielValide, jourReel, maintenant, texte } from './commandes.mts'
import { Refus, code } from './securite.mts'

export const STATUTS = ['nouvelle', 'en_cours', 'confirmee', 'refusee']
const MAX = 500

/** Enregistre une demande de groupe. Aucune place ni chambre n'est réservée : l'équipe confirme ensuite. */
export async function creerDelegation(db: Base, d: any) {
  if (d?.consentement !== true) throw new Refus('Votre accord sur le traitement de vos données est nécessaire pour envoyer la demande.')
  const entier = (v: unknown, champ: string, min: number, max: number) => {
    if (!Number.isInteger(v) || (v as number) < min || (v as number) > max) throw new Refus(`« ${champ} » : indiquez un nombre entre ${min} et ${max}.`)
    return v as number
  }
  const jour = (v: unknown, champ: string) => {
    if (!jourReel(String(v)) || String(v) < maintenant().slice(0, 10)) throw new Refus(`Vérifiez la date : ${champ}.`)
    return String(v)
  }
  if (d.genre !== 'france' && d.genre !== 'pays') throw new Refus('Indiquez si vous êtes une section de France ou une délégation d’un autre pays.')
  const pays = d.genre === 'france' ? 'France' : texte(d.pays, 'Pays', 60, 2)
  if (d.genre === 'pays' && pays.toLowerCase() === 'france') throw new Refus('Pour la France, choisissez « Section de France ».')
  const personnes = entier(d.personnes, 'Nombre de personnes', 2, MAX)
  let zone = null, lits = null, arrivee = null, depart = null
  if (d.hebergement === true) {
    if (!['paris', 'banlieue', 'indifferent'].includes(d.zone)) throw new Refus('Choisissez Paris, la banlieue ou sans préférence.')
    zone = d.zone
    lits = entier(d.lits, 'Personnes à héberger', 1, personnes)
    arrivee = jour(d.arrivee, 'arrivée'); depart = jour(d.depart, 'départ')
    if (depart <= arrivee) throw new Refus('La date de départ doit suivre la date d’arrivée.')
  }
  const id = `DEL-${code(6)}`
  await db.query(`INSERT INTO delegations (id, genre, point_focal, delegation, ville, pays, prenom, nom, courriel, telephone, personnes, zone, lits, arrivee, depart, message)
    VALUES ($1,$2,(SELECT id FROM points_focaux WHERE autres_pays AND $2 = 'pays'),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [id, d.genre, texte(d.delegation, 'Nom de la délégation', 120, 2), texte(d.ville, 'Ville', 80), pays,
      texte(d.chef?.prenom, 'Prénom', 60), texte(d.chef?.nom, 'Nom', 60), courrielValide(d.chef?.courriel), texte(d.chef?.telephone, 'Téléphone', 25, 6),
      personnes, zone, lits, arrivee, depart, String(d.message || '').trim().slice(0, 1000) || null])
  return id
}

/** Crée ou modifie un point focal. Un seul à la fois guide les délégations d'autres pays. */
export async function enregistrerPointFocal(db: Base, d: any) {
  const v = [texte(d.nom, 'Nom', 120, 2), texte(d.telephone, 'Téléphone', 25, 6), courrielValide(d.courriel), texte(d.ville, 'Ville en France', 80, 2), String(d.perimetre || '').trim().slice(0, 200), d.autresPays === true]
  const id = d.id ? String(d.id) : `PF-${code(6)}`
  await db.tx(async q => {
    await q.query(`SELECT pg_advisory_xact_lock(hashtext('points_focaux'))`)
    if (d.autresPays === true) await q.query('UPDATE points_focaux SET autres_pays = false WHERE autres_pays AND id <> $1', [id])
    const { rows } = d.id
      ? await q.query('UPDATE points_focaux SET nom = $2, telephone = $3, courriel = $4, ville = $5, perimetre = $6, autres_pays = $7 WHERE id = $1 RETURNING id', [id, ...v])
      : await q.query('INSERT INTO points_focaux (id, nom, telephone, courriel, ville, perimetre, autres_pays) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [id, ...v])
    if (!rows[0]) throw new Refus('Point focal introuvable.', 404)
    if (d.autresPays === true) await q.query(`UPDATE delegations SET point_focal = $1 WHERE genre = 'pays' AND point_focal IS NULL`, [id])
  })
}
