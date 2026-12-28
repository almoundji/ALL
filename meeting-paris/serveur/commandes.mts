import type { Base, Requeteur } from './db.mts'
import type { Article } from './catalogue.mts'
import { Refus, code } from './securite.mts'

export const MAX_BILLETS = 6
export const MAX_PRODUIT = 10
export const MAX_RESERVATION = 4
/** Limites qui empêchent de bloquer le stock sans payer. */
const MAX_PRODUITS_COMMANDE = 30, MAX_EN_ATTENTE = 3
/** Réservation du stock pendant le paiement. Stripe impose au moins 30 min de validité de session. */
export const RESERVATION_MIN = 35

type Ligne = {
  genre: 'place' | 'produit' | 'rencontre'; nom: string; detail: string; quantite: number; prix: number
  place?: string; pack?: string; taille?: string | null; porteurs?: string[]
}
type ArticleBase = Article & { actif: boolean }

export const texte = (v: unknown, champ: string, max: number, min = 1) => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''
  if (s.length < min || s.length > max) throw new Refus(`Vérifiez le champ « ${champ} ».`)
  return s
}
/** Numéro international « +33612345678 ». Sans indicatif, le numéro est considéré comme français. */
export function telephone(v: unknown) {
  let n = String(v ?? '').replace(/[\s.()/-]/g, '').replace(/^00/, '+')
  if (/^0[1-9]\d{8}$/.test(n)) n = '+33' + n.slice(1)
  if (!/^\+[1-9]\d{7,14}$/.test(n) || (n.startsWith('+33') && !/^\+33[1-9]\d{8}$/.test(n))) throw new Refus('Vérifiez le numéro de téléphone et son indicatif.')
  return n
}
/** Heure de Paris, « AAAA-MM-JJTHH:MM » : se compare directement aux dates saisies dans l'administration. */
export const maintenant = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T').slice(0, 16)
export const jourReel = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)
export const estPassee = (i: { jour?: string; debut?: string; fin?: string }) => `${i.jour}T${i.fin || i.debut || '23:59'}` < maintenant()
/** Traite l'une après l'autre les demandes d'une même adresse, pour que les plafonds soient exacts. */
const verrou = (q: Requeteur, cle: string) => q.query('SELECT pg_advisory_xact_lock(hashtext($1))', [cle])

export function courrielValide(v: unknown) {
  const s = texte(v, 'Adresse e-mail', 254).toLowerCase()
  if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(s)) throw new Refus('Vérifiez votre adresse e-mail.')
  return s
}
function quantite(v: unknown, max: number) {
  if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > max) throw new Refus(`Quantité invalide (maximum ${max}).`)
  return v as number
}

export async function reglages(q: Requeteur): Promise<any> {
  const { rows } = await q.query(`SELECT cle, valeur FROM reglages WHERE cle <> 'stripe_webhook'` /* secret : jamais transmis au navigateur */)
  return Object.fromEntries(rows.map(r => [r.cle, r.valeur]))
}

/** Remet en vente le stock des commandes non payées à temps. */
export async function libererExpirees(db: Base) {
  const { rows } = await db.query(`SELECT id FROM commandes WHERE statut = 'en_attente' AND expire_le < now() LIMIT 50`)
  for (const { id } of rows) await liberer(db, id)
}
export async function liberer(db: Base, id: string) {
  await db.tx(async q => {
    const { rows } = await q.query(
      `UPDATE commandes SET statut = 'expiree' WHERE id = $1 AND statut = 'en_attente' RETURNING skus`, [id])
    if (rows[0]) await bouger(q, rows[0].skus, 'reserve = reserve - $2')
  })
}

/** Applique un mouvement de stock, toujours dans le même ordre pour éviter les interblocages. */
async function bouger(q: Requeteur, skus: Record<string, number>, mouvement: string, condition = 'true') {
  let complet = true
  for (const sku of Object.keys(skus).sort()) {
    const { rows } = await q.query(
      `UPDATE stocks SET ${mouvement} WHERE sku = $1 AND ${condition} RETURNING (vendu + reserve > capacite) AS depasse`, [sku, skus[sku]])
    if (!rows[0]) return { ok: false as const, sku }
    if (rows[0].depasse) complet = false
  }
  return { ok: true as const, complet }
}

/** Valide un panier et réserve le stock. Les prix viennent toujours de la base, jamais du navigateur. */
export async function creerCommande(db: Base, d: any) {
  await libererExpirees(db)
  if (!Array.isArray(d?.lignes) || !d.lignes.length) throw new Refus('Votre panier est vide.')
  if (d.lignes.length > 30) throw new Refus('Votre panier contient trop d’articles différents.')
  if (d.cgv !== true) throw new Refus('Acceptez les conditions de vente pour continuer.')
  if (d.consentement !== true) throw new Refus('Votre accord sur le traitement de vos données est nécessaire pour émettre la commande.')
  const contact = {
    prenom: texte(d.contact?.prenom, 'Prénom', 60), nom: texte(d.contact?.nom, 'Nom', 60),
    courriel: courrielValide(d.contact?.courriel),
    telephone: d.contact?.telephone ? telephone(d.contact.telephone) : null,
  }

  return db.tx(async q => {
    const reg = await reglages(q)
    if (reg.phase !== 'ouverte') throw new Refus('Les ventes ne sont pas ouvertes.', 409)
    await verrou(q, contact.courriel)
    const { rows: [{ n: enCours }] } = await q.query(`SELECT count(*)::int AS n FROM commandes WHERE courriel = $1 AND statut = 'en_attente' AND expire_le > now()`, [contact.courriel])
    if (enCours >= MAX_EN_ATTENTE) throw new Refus(`Plusieurs commandes attendent déjà leur paiement pour cette adresse. Terminez l’une d’elles ou réessayez dans ${RESERVATION_MIN} minutes.`, 429)
    const articles = new Map<string, ArticleBase>(
      (await q.query('SELECT * FROM articles WHERE actif')).rows.map(a => [a.id, a]))
    const trouver = (id: unknown, genre: string) => {
      const a = articles.get(String(id))
      if (!a || a.genre !== genre) throw new Refus('Un article de votre panier n’est plus en vente. Retirez-le puis réessayez.', 409)
      return a
    }
    const skus: Record<string, number> = {}
    const noms: Record<string, string> = {}
    const prendre = (a: ArticleBase, taille: unknown, n: number) => {
      if (a.infos.tailles && !taille) throw new Refus(`Choisissez une taille pour « ${a.nom} ».`)
      const sku = a.infos.tailles ? `${a.id}:${taille}` : a.id
      skus[sku] = (skus[sku] || 0) + n
      noms[sku] = a.infos.tailles ? `${a.nom}, taille ${taille}` : a.nom
    }

    let billets = 0, produits = 0
    const parProduit: Record<string, number> = {}
    const lignes: Ligne[] = d.lignes.map((l: any): Ligne => {
      if (l?.genre === 'place') {
        const n = quantite(l.quantite, MAX_BILLETS)
        billets += n
        const place = trouver(l.place, 'place'), pack = trouver(l.pack, 'pack')
        prendre(place, null, n)
        const contenu = pack.infos.contenu || []
        const avecTaille = contenu.some(c => articles.get(c.produit)?.infos.tailles)
        for (const c of contenu) prendre(trouver(c.produit, 'produit'), l.taille, n)
        const porteurs = Array.from({ length: n }, (_, i) => texte(l.porteurs?.[i], 'Nom du porteur du billet', 120, 2))
        const taille = avecTaille ? String(l.taille) : null
        return {
          genre: 'place', nom: `Billet ${place.nom}`, detail: pack.nom + (taille ? `, taille ${taille}` : ''),
          quantite: n, prix: place.prix + pack.prix, place: place.id, pack: pack.id, taille, porteurs,
        }
      }
      if (l?.genre !== 'produit') throw new Refus('Votre panier contient un article inconnu.')
      const n = quantite(l.quantite, MAX_PRODUIT)
      produits += n
      const p = trouver(l.produit, 'produit'), cle = `${p.id}:${l.taille || ''}`
      parProduit[cle] = quantite((parProduit[cle] || 0) + n, MAX_PRODUIT)
      prendre(p, l.taille, n)
      return { genre: 'produit', nom: p.nom, detail: p.infos.tailles ? `Taille ${l.taille}` : '', quantite: n, prix: p.prix, taille: p.infos.tailles ? String(l.taille) : null }
    })
    if (billets > MAX_BILLETS) throw new Refus(`Vous pouvez réserver ${MAX_BILLETS} billets au maximum par commande.`)
    if (produits > MAX_PRODUITS_COMMANDE) throw new Refus(`Vous pouvez commander ${MAX_PRODUITS_COMMANDE} articles de la boutique au maximum.`)

    const aLivrer = produits > 0 && d.livraison === 'domicile'
    const adresse = aLivrer ? {
      rue: texte(d.adresse?.rue, 'Adresse', 160, 4), complement: d.adresse?.complement ? texte(d.adresse.complement, 'Complément', 100) : '',
      cp: texte(d.adresse?.cp, 'Code postal', 5, 5), ville: texte(d.adresse?.ville, 'Ville', 80), pays: 'France',
    } : null
    if (adresse && !/^\d{5}$/.test(adresse.cp)) throw new Refus('La livraison est proposée en France uniquement : vérifiez le code postal.')

    const r = await bouger(q, skus, 'reserve = reserve + $2', 'capacite - vendu - reserve >= $2')
    if (!r.ok) throw new Refus(`Il ne reste plus assez de stock pour « ${noms[r.sku]} ».`, 409)

    const port = aLivrer ? Number(reg.frais_port) : 0
    const total = port + lignes.reduce((s, l) => s + l.prix * l.quantite, 0)
    const id = `MP-${code(8)}`, jeton = code(26)
    await q.query(
      `INSERT INTO commandes (id, jeton, statut, prenom, nom, courriel, telephone, livraison, adresse, lignes, skus, frais_port, total, consenti_le, expire_le)
       VALUES ($1,$2,'en_attente',$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11,$12, now(), now() + $13 * interval '1 minute')`,
      [id, jeton, contact.prenom, contact.nom, contact.courriel, contact.telephone, aLivrer ? 'domicile' : 'sur_place',
        adresse && JSON.stringify(adresse), JSON.stringify(lignes), JSON.stringify(skus), port, total, RESERVATION_MIN])
    return { id, jeton, lignes, port, total, courriel: contact.courriel }
  })
}

/** Réservation gratuite d'un rendez-vous du programme : pas de paiement, billets émis aussitôt. */
export async function reserver(db: Base, d: any) {
  if (d?.consentement !== true) throw new Refus('Votre accord sur le traitement de vos données est nécessaire pour réserver.')
  const prenom = texte(d.contact?.prenom, 'Prénom', 60), nom = texte(d.contact?.nom, 'Nom', 60), courriel = courrielValide(d.contact?.courriel)
  const n = quantite(d.porteurs?.length, MAX_RESERVATION)
  const porteurs = Array.from({ length: n }, (_, i) => texte(d.porteurs[i], 'Nom de la personne', 125, 2))
  const id = `MP-${code(8)}`, jeton = code(26)
  await db.tx(async q => {
    const { rows: [r] } = await q.query(`SELECT * FROM articles WHERE id = $1 AND genre = 'rencontre' AND actif`, [String(d.rencontre)])
    if (!r || estPassee(r.infos)) throw new Refus('Ce rendez-vous n’est plus ouvert à la réservation.', 409)
    await verrou(q, courriel)
    const { rows: [{ n: deja }] } = await q.query(`SELECT count(*)::int AS n FROM billets b JOIN commandes c ON c.id = b.commande WHERE c.courriel = $1 AND b.place = $2 AND NOT b.annule`, [courriel, r.id])
    const { rows: [{ n: attente }] } = await q.query(`SELECT coalesce(sum((skus->>$2)::int), 0)::int AS n FROM commandes WHERE courriel = $1 AND statut = 'en_attente' AND skus ? $2`, [courriel, r.id])
    if (deja + attente + n > MAX_RESERVATION) throw new Refus(`${MAX_RESERVATION} places au maximum par adresse e-mail pour ce rendez-vous.`, 409)
    const skus = { [r.id]: n }
    if (!(await bouger(q, skus, 'reserve = reserve + $2', 'capacite - vendu - reserve >= $2')).ok) throw new Refus('Il ne reste plus assez de places pour ce rendez-vous.', 409)
    const ligne: Ligne = { genre: 'rencontre', nom: r.nom, detail: 'Entrée gratuite', quantite: n, prix: 0, place: r.id, pack: '', taille: null, porteurs }
    await q.query(
      `INSERT INTO commandes (id, jeton, statut, prenom, nom, courriel, livraison, lignes, skus, frais_port, total, consenti_le, expire_le)
       VALUES ($1,$2,'en_attente',$3,$4,$5,'sur_place',$6::jsonb,$7::jsonb,0,0, now(), now() + interval '5 minutes')`,
      [id, jeton, prenom, nom, courriel, JSON.stringify([ligne]), JSON.stringify(skus)])
  })
  await confirmer(db, id, null, 0)
  return { id, jeton }
}

/** Annulation par le visiteur d'une réservation gratuite, tant que personne n'est entré. */
export async function annulerReservation(db: Base, id: string) {
  return db.tx(async q => {
    await q.query('SELECT 1 FROM billets WHERE commande = $1 FOR UPDATE', [id]) // attend la fin d'un scan en cours
    const { rows: [c] } = await q.query(`UPDATE commandes SET statut = 'remboursee' WHERE id = $1 AND total = 0 AND statut = 'payee'
      AND lignes->0->>'genre' = 'rencontre' AND NOT EXISTS (SELECT 1 FROM billets WHERE commande = $1 AND entre_le IS NOT NULL) RETURNING skus`, [id])
    if (!c) return false
    await bouger(q, c.skus, 'vendu = vendu - $2')
    await q.query('UPDATE billets SET annule = true WHERE commande = $1', [id])
    return true
  })
}

/**
 * Enregistre le paiement et émet les billets. Peut être appelée plusieurs fois sans effet
 * (webhook répété, retour du client). Renvoie true lors de la première prise en compte.
 */
export async function confirmer(db: Base, id: string, paiement: string | null, montant: number): Promise<boolean> {
  return db.tx(async q => {
    const { rows: [c] } = await q.query('SELECT * FROM commandes WHERE id = $1 FOR UPDATE', [id])
    if (!c) throw new Error(`commande inconnue : ${id}`)
    if (c.statut === 'payee' || c.statut === 'remboursee') return false
    if (montant !== c.total) throw new Error(`montant inattendu pour ${id} : ${montant} au lieu de ${c.total}`)
    // Payée après expiration : le client a réglé, on honore la commande et on signale un éventuel dépassement.
    const r = await bouger(q, c.skus, c.statut === 'en_attente' ? 'reserve = reserve - $2, vendu = vendu + $2' : 'vendu = vendu + $2')
    await q.query(`UPDATE commandes SET statut = 'payee', payee_le = now(), paiement = $2, surbooking = $3 WHERE id = $1`,
      [id, paiement, c.statut === 'expiree' && r.ok && !r.complet])
    for (const l of c.lignes as Ligne[])
      for (const porteur of l.porteurs || [])
        await q.query('INSERT INTO billets (id, commande, place, pack, taille, porteur) VALUES ($1,$2,$3,$4,$5,$6)',
          [code(10), id, l.place, l.pack, l.taille, porteur])
    return true
  })
}

/** Remboursement intégral : annule les billets et remet le stock en vente, même si le paiement ne nous avait pas été signalé. */
export async function rembourser(db: Base, paiement: string, commande: string | null = null) {
  await db.tx(async q => {
    const { rows: [c] } = await q.query(`SELECT id, skus, statut FROM commandes WHERE (paiement = $1 OR id = $2) AND statut <> 'remboursee' FOR UPDATE`, [paiement, commande])
    if (!c) return
    await q.query(`UPDATE commandes SET statut = 'remboursee', paiement = $2, payee_le = coalesce(payee_le, now()) WHERE id = $1`, [c.id, paiement])
    if (c.statut !== 'expiree') await bouger(q, c.skus, c.statut === 'payee' ? 'vendu = vendu - $2' : 'reserve = reserve - $2')
    await q.query('UPDATE billets SET annule = true WHERE commande = $1', [c.id])
  })
}

/** Litige bancaire : billets suspendus, puis rétablis s'il est gagné. Le stock ne bouge pas. */
export async function suspendre(db: Base, paiement: string, suspendu: boolean) {
  await db.query(`UPDATE billets SET annule = $2 WHERE commande IN (SELECT id FROM commandes WHERE paiement = $1 AND statut = 'payee')`, [paiement, suspendu])
}
