import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import QRCode from 'qrcode'
import type { Base } from './db.mts'
import { manquants, type Config } from './config.mts'
import { MAX_BILLETS, MAX_PRODUIT, MAX_RESERVATION, annulerReservation, confirmer, courrielValide, creerCommande, estPassee, jourReel, liberer, libererExpirees, reglages, reserver } from './commandes.mts'
import { activerWebhook, etatStripe, ouvrirPaiement, rattraper, secretWebhook, traiterWebhook, verifierPaiement } from './paiement.mts'
import { envoyerConfirmation } from './courriel.mts'
import { suiviVentes } from './ventes.mts'
import { STATUTS, creerDelegation, enregistrerPointFocal } from './delegations.mts'
import { Refus, code, creerSession, egal, fermerSession, limiter, lireQr, lireSession, qrBillet, verifierCaptcha, type Role } from './securite.mts'

export function creerApp(db: Base, c: Config) {
  const app = new Hono().basePath('/api')

  app.use('*', bodyLimit({ maxSize: 256 * 1024 }))
  app.use('*', async (ctx, next) => {
    // Écritures depuis un autre site refusées (le webhook Stripe est, lui, authentifié par signature).
    const origine = ctx.req.header('origin')
    if (ctx.req.method !== 'GET' && !ctx.req.path.endsWith('/stripe') && origine
      && (URL.parse(origine)?.host ?? '') !== ctx.req.header('host') && origine !== c.urlSite) throw new Refus('Origine refusée.', 403)
    await next()
    if (!ctx.res.headers.has('cache-control')) ctx.header('cache-control', 'no-store')
  })
  app.onError((err, ctx) => {
    if (err instanceof Refus) return ctx.json({ erreur: err.message }, err.statut as 400)
    console.error(ctx.req.method, ctx.req.path, err)
    return ctx.json({ erreur: 'Une erreur est survenue. Réessayez dans un instant.' }, 500)
  })
  app.notFound(ctx => ctx.json({ erreur: 'Introuvable.' }, 404))

  const json = async (ctx: Context): Promise<any> => {
    const d = await ctx.req.json().catch(() => null)
    if (!d || typeof d !== 'object' || JSON.stringify(d).includes('\\u0000')) throw new Refus('Requête illisible.')
    return d
  }
  const exiger = async (ctx: Context, ...roles: Role[]) => {
    const r = await lireSession(db, c, getCookie(ctx, 'mp_session'))
    if (!r || !roles.includes(r)) throw new Refus('Connexion requise.', 401)
    return r
  }

  /** Ce qui empêche encore la vente réelle ; vide si tout est prêt. */
  const absents = async () => {
    const l = manquants(c)
    if (!c.demo && c.stripeCle && !await secretWebhook(c, db)) l.push('notifications Stripe (bouton « Activer » ci-dessous)')
    return l
  }

  // ---------- Public ----------
  app.get('/catalogue', async ctx => {
    await libererExpirees(db)
    const [reg, { rows: articles }, { rows: stocks }] = await Promise.all([
      reglages(db), db.query('SELECT * FROM articles WHERE actif ORDER BY ordre'),
      db.query('SELECT sku, article, taille, greatest(capacite - vendu - reserve, 0) AS reste FROM stocks ORDER BY ordre')])
    const vue = articles.filter(a => a.genre !== 'rencontre' || !estPassee(a.infos)).map(a => ({
      id: a.id, genre: a.genre, nom: a.nom, prix: a.prix, ...a.infos,
      // Le stock exact n'est publié que lorsqu'il devient utile à l'acheteur.
      stocks: stocks.filter(s => s.article === a.id).map(s => ({ taille: s.taille, reste: Math.min(s.reste, 21) })),
    }))
    // Mis en cache quelques secondes au bord : absorbe les pics de visites après une annonce.
    ctx.header('cache-control', 'public, max-age=0, must-revalidate')
    ctx.header('netlify-cdn-cache-control', 'public, max-age=10, stale-while-revalidate=30')
    return ctx.json({
      phase: reg.phase, evenement: reg.evenement, fraisPort: Number(reg.frais_port), demo: c.demo, stripeTest: c.demo && !!c.stripeCle, turnstile: c.turnstileSite,
      maxBillets: MAX_BILLETS, maxProduit: MAX_PRODUIT, maxReservation: MAX_RESERVATION, articles: vue,
    })
  })

  app.post('/inscription', async ctx => {
    await limiter(db, c, ctx, 'inscription', 20, 3600)
    const d = await json(ctx)
    if (d.consentement !== true) throw new Refus('Cochez la case d’accord pour être prévenu.')
    const courriel = courrielValide(d.courriel), prenom = String(d.prenom || '').trim().slice(0, 60)
    if (!prenom) throw new Refus('Indiquez votre prénom.')
    await verifierCaptcha(c, ctx, d.captcha)
    // Même réponse si l'adresse est déjà connue : la liste ne doit pas pouvoir être sondée.
    await db.query('INSERT INTO inscrits (courriel, prenom) VALUES ($1,$2) ON CONFLICT DO NOTHING', [courriel, prenom])
    return ctx.json({ ok: true })
  })

  app.post('/commandes', async ctx => {
    const manque = await absents()
    if (manque.length) {
      console.error('vente bloquée, réglages manquants :', manque.join(', '))
      throw new Refus('Le paiement n’est pas encore disponible.', 503)
    }
    await limiter(db, c, ctx, 'commande', 10, 600)
    const d = await json(ctx)
    await verifierCaptcha(c, ctx, d.captcha)
    const cmd = await creerCommande(db, d)
    return ctx.json({ url: await ouvrirPaiement(c, db, cmd) }, 201)
  })

  app.post('/delegations', async ctx => {
    await limiter(db, c, ctx, 'delegation', 5, 3600)
    const d = await json(ctx)
    await verifierCaptcha(c, ctx, d.captcha)
    return ctx.json({ id: await creerDelegation(db, d) }, 201)
  })

  app.post('/reservations', async ctx => {
    const manque = (await absents()).filter(m => !/stripe/i.test(m)) // gratuit : Stripe n'est pas nécessaire
    if (manque.length) {
      console.error('réservation bloquée, réglages manquants :', manque.join(', '))
      throw new Refus('Les réservations ne sont pas encore disponibles.', 503)
    }
    await limiter(db, c, ctx, 'reservation', 30, 3600)
    const d = await json(ctx)
    await verifierCaptcha(c, ctx, d.captcha)
    const { id, jeton } = await reserver(db, d)
    await envoyerConfirmation(c, db, id)
    return ctx.json({ url: `/commande#${id}.${jeton}` }, 201)
  })

  const maCommande = async (ctx: Context) => {
    const { rows: [cmd] } = await db.query('SELECT * FROM commandes WHERE id = $1', [ctx.req.param('id')])
    const jeton = (ctx.req.header('authorization') || '').replace(/^Bearer /, '')
    if (!cmd || !egal(cmd.jeton, jeton)) throw new Refus('Commande introuvable. Utilisez le lien reçu par e-mail.', 404)
    return cmd
  }
  app.get('/commandes/:id', async ctx => {
    let cmd = await maCommande(ctx)
    if (['en_attente', 'expiree'].includes(cmd.statut) && cmd.session_stripe && c.stripeCle) {
      const neuf = await verifierPaiement(c, db, cmd.session_stripe).catch(e => { console.error('vérification Stripe', e.message); return null })
      if (neuf) await envoyerConfirmation(c, db, neuf)
      cmd = await maCommande(ctx)
    }
    const [{ rows: billets }, reg] = await Promise.all([
      db.query(`SELECT b.id, b.porteur, b.taille, b.annule, b.entre_le, p.nom AS place, k.nom AS pack, coalesce(k.infos->'contenu', '[]') AS contenu,
        CASE WHEN p.genre = 'rencontre' THEN p.infos || jsonb_build_object('id', p.id) END AS rencontre
        FROM billets b JOIN articles p ON p.id = b.place LEFT JOIN articles k ON k.id = b.pack WHERE commande = $1 ORDER BY b.id`, [cmd.id]), reglages(db)])
    return ctx.json({
      id: cmd.id, statut: cmd.statut, prenom: cmd.prenom, courriel: cmd.courriel, courrielEnvoye: !!cmd.courriel_le,
      lignes: cmd.lignes.map((l: any) => ({ nom: l.nom, detail: l.detail, quantite: l.quantite, prix: l.prix, genre: l.genre })),
      livraison: cmd.livraison, adresse: cmd.adresse, fraisPort: cmd.frais_port, total: cmd.total, evenement: reg.evenement, demo: c.demo,
      billets: await Promise.all(billets.map(async b => ({
        ...b, qr: b.annule ? null : await QRCode.toString(qrBillet(c, b.id), { type: 'svg', margin: 2, errorCorrectionLevel: 'M' }),
      }))),
    })
  })
  app.post('/commandes/:id/annuler', async ctx => {
    if (!await annulerReservation(db, (await maCommande(ctx)).id)) throw new Refus('Cette réservation ne peut plus être annulée.', 409)
    return ctx.json({ ok: true })
  })
  app.post('/commandes/:id/demo', async ctx => {
    if (!c.demo || c.stripeCle) throw new Refus('Introuvable.', 404)
    const cmd = await maCommande(ctx)
    if ((await json(ctx)).reussi === true) await confirmer(db, cmd.id, `demo_${cmd.id}`, cmd.total)
    else await liberer(db, cmd.id)
    return ctx.json({ ok: true })
  })

  app.post('/stripe', async ctx => {
    const secret = c.stripeCle && await secretWebhook(c, db)
    if (!secret) throw new Refus('Introuvable.', 404)
    const corps = await ctx.req.text()
    let payee: string | null
    try { payee = await traiterWebhook(c, db, secret, corps, ctx.req.header('stripe-signature') || '') }
    catch (e) {
      if ((e as any).type === 'StripeSignatureVerificationError') throw new Refus('Signature invalide.', 400)
      throw e // 500 : Stripe réessaiera
    }
    if (payee) await envoyerConfirmation(c, db, payee)
    return ctx.json({ recu: true })
  })

  // ---------- Connexion de l'équipe ----------
  app.get('/session', async ctx => ctx.json({ role: await lireSession(db, c, getCookie(ctx, 'mp_session')), demo: c.demo }))
  app.post('/session', async ctx => {
    const oublier = await limiter(db, c, ctx, 'connexion', 10, 900)
    const { code: saisi } = await json(ctx)
    const role: Role | null = c.adminMotDePasse && egal(String(saisi), c.adminMotDePasse) ? 'admin'
      : c.controleCode && egal(String(saisi), c.controleCode) ? 'controle' : null
    if (!role) throw new Refus('Code incorrect.', 401)
    await oublier() // seuls les échecs comptent : toute l'équipe peut partager le même réseau
    const s = creerSession(c, role)
    setCookie(ctx, 'mp_session', s.valeur, { httpOnly: true, sameSite: 'Strict', secure: c.urlSite.startsWith('https'), path: '/', maxAge: s.duree })
    return ctx.json({ role })
  })
  app.delete('/session', async ctx => { await fermerSession(db, c, getCookie(ctx, 'mp_session')); deleteCookie(ctx, 'mp_session', { path: '/' }); return ctx.json({ ok: true }) })

  // ---------- Contrôle à l'entrée ----------
  // « meeting » regroupe toutes les catégories de places ; sinon, identifiant du rendez-vous contrôlé.
  const POUR = `CASE WHEN p.genre = 'rencontre' THEN p.id ELSE 'meeting' END`
  const affluence = async (pour: string) => (await db.query(
    `SELECT count(*)::int AS billets, count(entre_le)::int AS entres FROM billets b JOIN articles p ON p.id = b.place WHERE NOT annule AND ${POUR} = $1`, [pour])).rows[0]
  app.get('/controle', async ctx => {
    await exiger(ctx, 'admin', 'controle')
    const { rows } = await db.query(`SELECT id, nom, infos->>'jour' AS jour FROM articles WHERE genre = 'rencontre' AND (actif OR id IN (SELECT place FROM billets)) ORDER BY infos->>'jour', ordre`)
    return ctx.json({ entrees: [{ id: 'meeting', nom: 'Tera Meeting' }, ...rows], ...await affluence(ctx.req.query('pour') || 'meeting') })
  })
  app.post('/controle', async ctx => {
    await exiger(ctx, 'admin', 'controle')
    const d = await json(ctx), pour = String(d.pour || 'meeting'), id = lireQr(c, String(d.qr || ''))
    if (!id) return ctx.json({ resultat: 'faux', ...await affluence(pour) })
    // Une seule requête : deux agents qui scannent le même billet ne peuvent pas le valider deux fois.
    const { rows: [entre] } = await db.query(`UPDATE billets b SET entre_le = now() FROM articles p
      WHERE b.id = $1 AND p.id = b.place AND ${POUR} = $2 AND b.entre_le IS NULL AND NOT b.annule RETURNING b.id`, [id, pour])
    const { rows: [b] } = await db.query(`SELECT b.porteur, b.taille, b.annule, b.entre_le, p.nom AS place, k.nom AS pack, ${POUR} AS pour
      FROM billets b JOIN articles p ON p.id = b.place LEFT JOIN articles k ON k.id = b.pack WHERE b.id = $1`, [id])
    return ctx.json({ resultat: entre ? 'valide' : !b ? 'faux' : b.annule ? 'annule' : b.pour !== pour ? 'autre' : 'deja', billet: b, ...await affluence(pour) })
  })

  // ---------- Administration ----------
  app.use('/admin/*', async (ctx, next) => { await exiger(ctx, 'admin'); await next() })

  app.get('/admin/synthese', async ctx => {
    await libererExpirees(db)
    const [reg, articles, stocks, ventes, inscrits, aff] = await Promise.all([
      reglages(db), db.query('SELECT id, genre, nom, prix, actif, infos FROM articles ORDER BY ordre'), db.query('SELECT * FROM stocks ORDER BY ordre'),
      db.query(`SELECT count(*) FILTER (WHERE total > 0)::int AS commandes, count(*) FILTER (WHERE total = 0)::int AS reservations, coalesce(sum(total),0)::int AS total, count(*) FILTER (WHERE surbooking)::int AS surbooking,
        count(*) FILTER (WHERE courriel_le IS NULL)::int AS sans_courriel,
        count(*) FILTER (WHERE total > 0 AND id IN (SELECT commande FROM billets WHERE annule))::int AS litiges FROM commandes WHERE statut = 'payee'`),
      db.query('SELECT count(*)::int AS n FROM inscrits'), affluence('meeting')])
    return ctx.json({
      demo: c.demo, manquants: await absents(), reglages: reg, articles: articles.rows, stocks: stocks.rows,
      ventes: ventes.rows[0], inscrits: inscrits.rows[0].n, affluence: aff,
    })
  })
  app.get('/admin/ventes', async ctx => {
    await libererExpirees(db)
    const n = Number(ctx.req.query('jours') || 0)
    if (![0, 7, 30].includes(n)) throw new Refus('Période inconnue.')
    return ctx.json(await suiviVentes(db, n))
  })
  app.get('/admin/commandes', async ctx => {
    const q = `%${(ctx.req.query('q') || '').trim().replace(/[\\%_]/g, '\\$&')}%`
    const { rows } = await db.query(`SELECT id, statut, prenom, nom, courriel, telephone, livraison, adresse, lignes, total, surbooking, cree_le, courriel_le, traitee_le
      FROM commandes WHERE statut IN ('payee','remboursee') AND (id ILIKE $1 OR courriel ILIKE $1 OR prenom || ' ' || nom ILIKE $1) ORDER BY payee_le DESC LIMIT 100`, [q])
    return ctx.json(rows)
  })
  app.post('/admin/commandes/:id/courriel', async ctx => {
    if (!await envoyerConfirmation(c, db, ctx.req.param('id'))) throw new Refus('E-mail non envoyé : vérifiez la configuration du service d’envoi.', 502)
    return ctx.json({ ok: true })
  })
  app.post('/admin/commandes/:id/traitee', async ctx => {
    const { traitee } = await json(ctx)
    await db.query('UPDATE commandes SET traitee_le = CASE WHEN $2::boolean THEN now() END WHERE id = $1', [ctx.req.param('id'), traitee === true])
    return ctx.json({ ok: true })
  })
  app.get('/admin/delegations', async ctx => {
    const [delegations, points] = await Promise.all([
      db.query(`SELECT *, arrivee::text, depart::text FROM delegations ORDER BY genre, statut = 'nouvelle' DESC, cree_le DESC LIMIT 5000`),
      db.query('SELECT * FROM points_focaux ORDER BY nom')])
    return ctx.json({ delegations: delegations.rows, points: points.rows })
  })
  app.patch('/admin/delegations/:id', async ctx => {
    const { statut, point } = await json(ctx)
    if (statut !== undefined && !STATUTS.includes(statut)) throw new Refus('Statut inconnu.')
    if (point && !(await db.query('SELECT 1 FROM points_focaux WHERE id = $1', [String(point)])).rows[0]) throw new Refus('Point focal introuvable.', 404)
    const { rows } = await db.query('UPDATE delegations SET statut = coalesce($2, statut), point_focal = CASE WHEN $3::boolean THEN $4 ELSE point_focal END WHERE id = $1 RETURNING id',
      [ctx.req.param('id'), statut ?? null, point !== undefined, point ? String(point) : null])
    if (!rows[0]) throw new Refus('Délégation introuvable.', 404)
    return ctx.json({ ok: true })
  })
  // Droit à l'effacement
  app.delete('/admin/delegations/:id', async ctx => {
    await db.query('DELETE FROM delegations WHERE id = $1', [ctx.req.param('id')])
    return ctx.json({ ok: true })
  })
  app.post('/admin/inscrits/effacer', async ctx => {
    const { rows } = await db.query('DELETE FROM inscrits WHERE courriel = $1 RETURNING courriel', [courrielValide((await json(ctx)).courriel)])
    if (!rows[0]) throw new Refus('Aucun inscrit avec cette adresse.', 404)
    return ctx.json({ ok: true })
  })
  app.post('/admin/points-focaux', async ctx => { await enregistrerPointFocal(db, await json(ctx)); return ctx.json({ ok: true }) })
  app.delete('/admin/points-focaux/:id', async ctx => {
    await db.query('DELETE FROM points_focaux WHERE id = $1', [ctx.req.param('id')]) // ses délégations restent, sans point focal
    return ctx.json({ ok: true })
  })
  app.get('/admin/stripe', async ctx => ctx.json(await etatStripe(c, db)))
  app.post('/admin/stripe', async ctx => {
    if (!c.stripeCle) throw new Refus('Ajoutez d’abord STRIPE_SECRET_KEY dans Netlify, puis redéployez.')
    try { await activerWebhook(c, db) } catch (e) {
      console.error('webhook Stripe', e)
      throw new Refus(`Stripe a refusé l’activation : ${(e as Error).message}`, 502)
    }
    return ctx.json(await etatStripe(c, db))
  })
  app.patch('/admin/reglages', async ctx => {
    const d = await json(ctx)
    if (!['annonce', 'ouverte', 'fermee'].includes(d.phase)) throw new Refus('Phase inconnue.')
    const net = (v: unknown) => String(v || '').trim().slice(0, 160) || null
    const date = net(d.date)
    if (date && (!/^.{10}(T([01]\d|2[0-3]):[0-5]\d)?$/.test(date) || !jourReel(date.slice(0, 10)))) throw new Refus('Date invalide.')
    const live = String(d.live || '').trim()
    if (live && (live.length > 500 || URL.parse(live)?.protocol !== 'https:')) throw new Refus('Lien du live invalide : il doit commencer par https://')
    if (!Number.isInteger(d.fraisPort) || d.fraisPort < 0) throw new Refus('Frais de port invalides.')
    await db.tx(async q => {
      for (const [k, v] of Object.entries({ phase: d.phase, evenement: { date, lieu: net(d.lieu), adresse: net(d.adresse), acces: net(d.acces), creditSalle: net(d.creditSalle), live: live || null, deroule: String(d.deroule || '').trim().slice(0, 400) || null }, frais_port: d.fraisPort }))
        await q.query('UPDATE reglages SET valeur = $2::jsonb WHERE cle = $1', [k, JSON.stringify(v)])
    })
    return ctx.json({ ok: true })
  })
  app.post('/admin/rencontres', async ctx => {
    const d = await json(ctx), t = (v: unknown, max: number) => String(v || '').trim().slice(0, max)
    const nom = t(d.nom, 120), jour = t(d.jour, 10), debut = t(d.debut, 5), fin = t(d.fin, 5)
    if (!nom || !jourReel(jour)) throw new Refus('Indiquez un titre et une date.')
    if ([debut, fin].some(h => h && !/^([01]\d|2[0-3]):[0-5]\d$/.test(h)) || (fin && !debut)) throw new Refus('Horaires invalides.')
    if (!Number.isInteger(d.capacite) || d.capacite < 0 || d.capacite > 100_000) throw new Refus('Nombre de places invalide.')
    if (typeof d.actif !== 'boolean') throw new Refus('Requête incomplète.')
    const infos = JSON.stringify({ texte: t(d.texte, 400), jour, debut, fin, lieu: t(d.lieu, 160) })
    const id = d.id ? String(d.id) : `rdv-${code(6)}`
    await db.tx(async q => {
      if (d.id) {
        const { rows } = await q.query(`UPDATE articles SET nom = $2, infos = $3::jsonb, actif = $4 WHERE id = $1 AND genre = 'rencontre' RETURNING id`, [id, nom, infos, d.actif])
        if (!rows[0]) throw new Refus('Rendez-vous introuvable.', 404)
        const m = await q.query('UPDATE stocks SET capacite = $2 WHERE sku = $1 AND vendu + reserve <= $2 RETURNING sku', [id, d.capacite])
        if (!m.rows[0]) throw new Refus('Impossible de descendre sous le nombre de places déjà réservées.', 409)
      } else {
        await q.query(`INSERT INTO articles (id, genre, nom, prix, actif, ordre, infos) VALUES ($1,'rencontre',$2,0,$3,1000,$4::jsonb)`, [id, nom, d.actif, infos])
        await q.query('INSERT INTO stocks (sku, article, capacite, ordre) VALUES ($1,$1,$2,1000)', [id, d.capacite])
      }
    })
    return ctx.json({ id })
  })
  app.patch('/admin/articles/:id', async ctx => {
    const d = await json(ctx)
    if (!Number.isInteger(d.prix) || d.prix < 0 || d.prix > 1_000_000 || typeof d.actif !== 'boolean') throw new Refus('Prix invalide.')
    await db.query('UPDATE articles SET prix = $2, actif = $3 WHERE id = $1 AND genre <> \'rencontre\'', [ctx.req.param('id'), d.prix, d.actif])
    return ctx.json({ ok: true })
  })
  app.patch('/admin/stocks/:sku', async ctx => {
    const { capacite } = await json(ctx)
    if (!Number.isInteger(capacite) || capacite < 0 || capacite > 1_000_000) throw new Refus('Quantité invalide.')
    const { rows } = await db.query('UPDATE stocks SET capacite = $2 WHERE sku = $1 AND vendu + reserve <= $2 RETURNING sku', [ctx.req.param('sku'), capacite])
    if (!rows[0]) throw new Refus('Impossible de descendre sous la quantité déjà vendue ou en cours de paiement.', 409)
    return ctx.json({ ok: true })
  })

  // Exports CSV (séparateur « ; » et BOM pour Excel en français)
  const cellule = (v: unknown) => {
    let s = v instanceof Date ? v.toISOString() : String(v ?? '')
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // empêche l'exécution de formules
    return `"${s.replaceAll('"', '""')}"`
  }
  const EXPORTS: Record<string, string> = {
    commandes: `SELECT c.id, statut, payee_le, prenom, nom, courriel, telephone, livraison, adresse->>'rue' AS rue, adresse->>'complement' AS complement,
      adresse->>'cp' AS cp, adresse->>'ville' AS ville, (SELECT string_agg((l->>'quantite') || ' x ' || (l->>'nom') || ' ' || (l->>'detail'), ' | ') FROM jsonb_array_elements(lignes) l) AS contenu,
      round(frais_port / 100.0, 2) AS frais_port_eur, round(total / 100.0, 2) AS total_eur, traitee_le FROM commandes c WHERE statut IN ('payee','remboursee') ORDER BY payee_le`,
    billets: `SELECT b.id, commande, porteur, p.nom AS place, pack, taille, annule, entre_le FROM billets b JOIN articles p ON p.id = b.place ORDER BY p.ordre, commande`,
    delegations: `SELECT d.id, statut, genre AS type, delegation, d.ville, pays, prenom AS chef_prenom, d.nom AS chef_nom, d.courriel, d.telephone, p.nom AS point_focal, p.telephone AS point_focal_telephone, personnes, zone AS hebergement, lits, arrivee::text, depart::text, message, d.cree_le FROM delegations d LEFT JOIN points_focaux p ON p.id = d.point_focal ORDER BY genre, d.cree_le`,
    inscrits: `SELECT courriel, prenom, consenti_le FROM inscrits ORDER BY consenti_le`,
  }
  app.get('/admin/export/:quoi', async ctx => {
    const quoi = ctx.req.param('quoi')
    if (!Object.hasOwn(EXPORTS, quoi)) throw new Refus('Export inconnu.', 404)
    const { rows } = await db.query(EXPORTS[quoi])
    const cols = Object.keys(rows[0] || { vide: '' })
    ctx.header('content-type', 'text/csv; charset=utf-8')
    ctx.header('content-disposition', `attachment; filename="${quoi}.csv"`)
    return ctx.body('\ufeff' + [cols, ...rows.map(r => cols.map(k => r[k]))].map(l => l.map(cellule).join(';')).join('\r\n'))
  })

  return app
}

/** Ménage périodique : stock bloqué, paniers abandonnés (données personnelles) et compteurs périmés. */
export async function menage(db: Base, c: Config) {
  // Avant de libérer le stock : retrouve les paiements dont la notification s'est perdue.
  if (c.stripeCle) for (const id of await rattraper(c, db)) await envoyerConfirmation(c, db, id)
  await libererExpirees(db)
  await db.query(`DELETE FROM commandes WHERE statut = 'expiree' AND expire_le < now() - interval '7 days'`)
  await db.query('DELETE FROM limites WHERE fenetre < extract(epoch FROM now()) - 7200')
}
