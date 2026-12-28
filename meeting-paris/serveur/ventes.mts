import type { Base } from './db.mts'
import { maintenant } from './commandes.mts'

type Jour = { jour: string; total: number; commandes: number; billets: number }
const PAYEES = `(SELECT *, to_char(payee_le AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS jour FROM commandes WHERE statut IN ('payee','remboursee') AND total > 0) c`
const decaler = (jour: string, n: number) => new Date(Date.parse(jour) + n * 864e5).toISOString().slice(0, 10)

/**
 * Suivi des ventes sur les « n » derniers jours, aujourd'hui compris (0 : depuis la première vente).
 * Jours comptés à l'heure de Paris. Les commandes remboursées sont exclues et totalisées à part.
 */
export async function suiviVentes(db: Base, n: number) {
  const fin = maintenant().slice(0, 10)
  const { rows: tous } = await db.query<Jour>(`SELECT jour, sum(total)::int AS total, count(*)::int AS commandes,
    sum((SELECT coalesce(sum((l->>'quantite')::int), 0) FROM jsonb_array_elements(lignes) l WHERE l->>'genre' = 'place'))::int AS billets
    FROM ${PAYEES} WHERE statut = 'payee' GROUP BY 1 ORDER BY 1`)
  const debut = n ? decaler(fin, 1 - n) : tous[0]?.jour ?? fin
  const [lignes, montants, places, stocks, attente, indicatifs, groupes, rencontres] = await Promise.all([
    db.query(`SELECT l->>'genre' AS genre, l->>'place' AS place, l->>'pack' AS pack, CASE WHEN l->>'genre' = 'produit' THEN l->>'nom' END AS nom,
      sum((l->>'quantite')::int)::int AS quantite, sum((l->>'quantite')::int * (l->>'prix')::int)::int AS montant
      FROM ${PAYEES}, jsonb_array_elements(lignes) l WHERE statut = 'payee' AND jour >= $1 GROUP BY 1, 2, 3, 4`, [debut]),
    db.query(`SELECT coalesce(sum(frais_port) FILTER (WHERE statut = 'payee'), 0)::int AS port, count(*) FILTER (WHERE statut = 'remboursee')::int AS remboursees,
      coalesce(sum(total) FILTER (WHERE statut = 'remboursee'), 0)::int AS rembourse FROM ${PAYEES} WHERE jour >= $1`, [debut]),
    db.query(`SELECT id, genre, nom, actif FROM articles WHERE genre IN ('place','pack') ORDER BY ordre`),
    db.query(`SELECT s.sku, s.taille, s.capacite, s.vendu, s.reserve, a.nom, a.genre FROM stocks s JOIN articles a ON a.id = s.article WHERE a.genre <> 'rencontre' ORDER BY s.ordre`),
    db.query(`SELECT count(*)::int AS n FROM commandes WHERE statut = 'en_attente' AND total > 0 AND expire_le > now()`),
    // Début du numéro seulement : assez pour reconnaître le pays, pas la personne.
    db.query(`SELECT left(coalesce(telephone, ''), 5) AS debut, count(*)::int AS quantite, sum(total)::int AS montant
      FROM ${PAYEES} WHERE statut = 'payee' AND jour >= $1 GROUP BY 1`, [debut]),
    db.query(`SELECT genre, pays, delegation, ville, personnes, coalesce(lits, 0) AS lits, zone, statut, point_focal IS NOT NULL AS suivie FROM delegations ORDER BY personnes DESC, cree_le`),
    db.query(`SELECT a.id, a.nom, a.actif, a.infos->>'jour' AS jour, a.infos->>'debut' AS debut, s.capacite, s.vendu,
      (SELECT count(*)::int FROM billets b WHERE b.place = a.id AND b.entre_le IS NOT NULL AND NOT b.annule) AS entres
      FROM articles a JOIN stocks s ON s.sku = a.id WHERE a.genre = 'rencontre' AND (a.actif OR s.vendu > 0) ORDER BY 4, 5`),
  ])
  const parJour = new Map(tous.map(j => [j.jour, j])), jours: Jour[] = []
  for (let j = debut; j <= fin; j = decaler(j, 1)) jours.push(parJour.get(j) ?? { jour: j, total: 0, commandes: 0, billets: 0 })
  const somme = (l: any[], c: string) => l.reduce((s, x) => s + x[c], 0)
  const par = (champ: 'place' | 'pack') => places.rows.filter(a => a.genre === champ).map(a => {
    const l = lignes.rows.filter(x => x[champ] === a.id)
    return { nom: a.nom, quantite: somme(l, 'quantite'), montant: somme(l, 'montant') }
  })
  const boutique = lignes.rows.filter(l => l.genre === 'produit').map(({ nom, quantite, montant }) => ({ nom, quantite, montant })).sort((a, b) => b.montant - a.montant)
  const avant = n ? tous.filter(j => j.jour >= decaler(debut, -n) && j.jour < debut) : null
  return {
    debut, fin, jours, tarifs: par('place'), packs: par('pack'), boutique,
    total: somme(jours, 'total'), commandes: somme(jours, 'commandes'), billets: somme(jours, 'billets'),
    totalBilletterie: somme(par('place'), 'montant'), totalBoutique: somme(boutique, 'montant'), ...montants.rows[0],
    precedent: avant && somme(avant, 'total'),
    indicatifs: indicatifs.rows, delegations: groupes.rows, rencontres: rencontres.rows,
    stocks: stocks.rows, enPaiement: attente.rows[0].n,
  }
}
