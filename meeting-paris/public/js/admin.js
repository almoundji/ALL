import { $, api, esc, euros, message, panne } from './commun.js'
import { champTelephone } from './telephone.js'
const T = $('#tableau')
let minuterie
const dire = t => { $('#annonce').textContent = t; clearTimeout(minuterie); minuterie = setTimeout(() => $('#annonce').textContent = '', 5000) }
const PHASES = { annonce: 'Annonce (liste d’alerte)', ouverte: 'Ventes ouvertes', fermee: 'Ventes fermées' }
async function ouvrir() {
  const { role } = await api('/session')
  $('#connexion').hidden = role === 'admin'; $('#sortie').hidden = T.hidden = role !== 'admin'
  if (role === 'admin') await afficher()
}
$('#connexion').addEventListener('submit', async e => {
  e.preventDefault()
  try {
    const { role } = await api('/session', 'POST', { code: $('#code').value }); $('#code').value = ''
    if (role === 'controle') location.href = '/controle'; else await ouvrir()
  } catch (err) { message($('#connexion .message'), err.message, true) }
})
$('#sortie').addEventListener('click', async () => { await api('/session', 'DELETE'); ouvrir() })

async function afficher() {
  const d = await api('/admin/synthese'), r = d.reglages, v = d.ventes
  T.innerHTML = `
  ${d.manquants.length ? `<p class="note">Vente impossible, réglages Netlify manquants : ${d.manquants.join(', ')}.</p>` : ''}
  ${v.surbooking ? `<p class="note">${v.surbooking} commande(s) payée(s) après expiration dépassent le stock : à vérifier.</p>` : ''}
  ${v.litiges ? `<p class="note">${v.litiges} commande(s) en litige bancaire : billets suspendus, à traiter dans Stripe.</p>` : ''}
  ${v.sans_courriel ? `<p class="note">${v.sans_courriel} commande(s) payée(s) sans e-mail de confirmation envoyé.</p>` : ''}
  <div class="chiffres"><div><b>${euros(v.total)}</b>encaissés</div><div><b>${v.commandes}</b>commandes payées${v.reservations ? `, ${v.reservations} réservations gratuites` : ''}</div><div><b>${d.affluence.billets}</b>billets émis, ${d.affluence.entres} entrées</div><div><b>${d.inscrits}</b>inscrits à l’alerte</div></div>
  <p><a class="bouton vert" href="/ventes">Tableau de bord</a></p>
  <div class="panneau" id="stripe"><h2>Paiement Stripe</h2><p>Vérification…</p></div>
  <form class="panneau" id="reglages"><h2>Meeting</h2><div class="champs">
    <label>État des ventes<select name="phase">${Object.entries(PHASES).map(([k, t]) => `<option value="${k}"${k === r.phase ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Date<input type="date" name="date" value="${esc(r.evenement.date?.split('T')[0])}"></label>
    <label>Heure à Paris (facultative)<input type="time" name="heure" value="${esc(r.evenement.date?.split('T')[1])}"></label>
    <label>Salle<input name="lieu" maxlength="160" value="${esc(r.evenement.lieu)}"></label>
    <label>Adresse<input name="adresse" maxlength="160" value="${esc(r.evenement.adresse)}"></label>
    <label>Accès (métro, tram)<input name="acces" maxlength="160" value="${esc(r.evenement.acces)}"></label>
    <label>Crédit des photos de la salle<input name="creditSalle" maxlength="160" value="${esc(r.evenement.creditSalle)}"></label>
    <label class="tout">Lien du live (YouTube ou Facebook)<input name="live" type="url" maxlength="500" placeholder="https://" value="${esc(r.evenement.live)}"></label>
    <label class="tout">Déroulé public (accueil, ouverture, fin)<input name="deroule" maxlength="400" value="${esc(r.evenement.deroule)}"></label>
    <label>Frais de livraison (€)<input name="port" type="number" min="0" step="0.01" required value="${r.frais_port / 100}"></label></div>
    <p><button class="bouton vert">Enregistrer</button></p></form>
  <div class="panneau"><h2>Programme public</h2><p>Un rendez-vous reste invisible tant que « Publié » n’est pas coché. Une fois publié, il est ouvert à la réservation gratuite.</p>
    <div id="rencontres">${rencontres(d)}</div></div>
  <div class="panneau"><h2>Délégations</h2><div id="delegations"></div></div>
  <div class="panneau"><h2>Points focaux délégations</h2><p>Personnes basées en France qui suivent les délégations. Leurs coordonnées restent dans cette page.</p><div id="points"></div></div>
  <div class="panneau"><h2>Prix</h2><div class="defile"><table><thead><tr><th>Article</th><th>Prix (€)</th><th>En vente</th></tr></thead><tbody>${d.articles.filter(a => a.genre !== 'rencontre').map(a => `<tr data-article="${esc(a.id)}"><td>${esc(a.nom)}${a.genre === 'pack' ? ' (supplément)' : ''}</td><td><input type="number" min="0" step="0.01" value="${a.prix / 100}" aria-label="Prix de ${esc(a.nom)}"></td><td><input type="checkbox"${a.actif ? ' checked' : ''} aria-label="${esc(a.nom)} en vente"></td></tr>`).join('')}</tbody></table></div></div>
  <div class="panneau"><h2>Places et stocks</h2><div class="defile"><table><thead><tr><th>Article</th><th>Capacité</th><th>Vendus</th><th>En paiement</th><th></th></tr></thead><tbody>${d.stocks.filter(s => !s.sku.startsWith('rdv-')).map(s => `<tr data-sku="${esc(s.sku)}"><td>${esc(d.articles.find(a => a.id === s.article).nom)}${s.taille ? `, ${esc(s.taille)}` : ''}</td><td><input type="number" min="0" value="${s.capacite}" aria-label="Capacité"></td><td>${s.vendu}</td><td>${s.reserve}</td><td><div class="jauge"><i style="width:${Math.min(100, s.capacite ? s.vendu / s.capacite * 100 : 0)}%"></i></div></td></tr>`).join('')}</tbody></table></div></div>
  <div class="panneau"><h2>Commandes</h2><form id="recherche"><label>Référence, nom ou e-mail<input type="search" name="q"></label></form><div class="defile" id="commandes"></div></div>
  <div class="panneau"><h2>Exports</h2><p>Ces fichiers contiennent des données sensibles : ne les partagez pas par messagerie.</p><p class="actions">${['commandes', 'billets', 'delegations', 'inscrits'].map(x => `<a class="bouton contour" href="/api/admin/export/${x}">${x[0].toUpperCase() + x.slice(1)} (CSV)</a>`).join('')}</p><form id="oubli"><label>Désinscrire une adresse de l’alerte<input type="email" name="courriel" required></label><p><button class="bouton contour">Désinscrire</button></p></form></div>`
  chercher('')
  chargerDelegations().catch(e => $('#delegations').textContent = e.message)
  api('/admin/stripe').then(montrerStripe, e => montrerStripe({ cle: true, erreur: e.message }))
}
const ETATS = { nouvelle: 'Nouvelle', en_cours: 'En cours', confirmee: 'Confirmée', refusee: 'Refusée' }, ZONES = { paris: 'Paris', banlieue: 'Banlieue', indifferent: 'Paris ou banlieue' }
function montrerDelegations({ delegations: l, points }, fiches) {
  const jour = j => j.split('-').reverse().slice(0, 2).join('/'), choix = (o, x) => o.map(([k, t]) => `<option value="${esc(k)}"${k === (x || '') ? ' selected' : ''}>${esc(t)}</option>`).join('')
  const bloc = (titre, genre) => {
    const g = l.filter(d => d.genre === genre), actives = g.filter(d => d.statut !== 'refusee'), somme = c => actives.reduce((s, d) => s + (d[c] || 0), 0)
    return `<h3>${titre}</h3>${g.length ? `<p><b>${somme('personnes')} personnes attendues, ${somme('lits')} à héberger</b></p><div class="defile"><table><thead><tr><th>Délégation</th><th>Chef de délégation</th><th>Personnes</th><th>Hébergement</th><th>Point focal et suivi</th></tr></thead><tbody>${g.map(d => `<tr data-delegation="${esc(d.id)}"><td><b>${esc(d.delegation)}</b><br>${esc(d.ville)}${genre === 'pays' ? `, ${esc(d.pays)}` : ''}<br>${esc(d.id)}</td><td>${esc(d.prenom)} ${esc(d.nom)}<br>${esc(d.telephone)}<br>${esc(d.courriel)}</td><td>${d.personnes}</td>
    <td>${d.zone ? `${d.lits} personne(s)<br>${ZONES[d.zone]}<br>du ${jour(d.arrivee)} au ${jour(d.depart)}` : 'Non'}${d.message ? `<br>${esc(d.message)}` : ''}</td><td><select name="point" aria-label="Point focal de ${esc(d.delegation)}">${choix([['', 'Point focal à désigner'], ...points.map(p => [p.id, p.nom])], d.point_focal)}</select><select name="statut" aria-label="Suivi de ${esc(d.delegation)}">${choix(Object.entries(ETATS), d.statut)}</select><button type="button" class="lien" data-effacer="${esc(d.id)}">Effacer</button></td></tr>`).join('')}</tbody></table></div>` : '<p>Aucune demande.</p>'}`
  }
  const fiche = p => {
    const x = (nom, label, type, plus = '') => `<label>${label}<input name="${nom}" type="${type}" value="${esc(p?.[nom])}" maxlength="200" ${plus}></label>`
    return `<form class="brouillon" data-point="${esc(p?.id)}"><h3>${p ? esc(p.nom) : 'Ajouter un point focal'}</h3>${p ? `<p>${l.filter(d => d.point_focal === p.id).length} délégation(s) suivie(s)</p>` : ''}<div class="champs">${x('nom', 'Prénom et nom', 'text', 'required')}${x('ville', 'Ville en France', 'text', 'required')}${x('telephone', 'Téléphone', 'tel', 'required')}${x('courriel', 'Adresse e-mail', 'email', 'required')}<label class="tout">Délégations suivies (sections ou pays)<input name="perimetre" maxlength="200" value="${esc(p?.perimetre)}"></label></div>
      <p><label class="case"><input type="checkbox" name="autresPays"${p?.autres_pays ? ' checked' : ''}><span>Guide les délégations d’autres pays : leurs demandes lui sont confiées par défaut</span></label></p>
      <p class="actions"><button class="bouton ${p ? 'vert' : 'contour'}">${p ? 'Enregistrer' : 'Ajouter'}</button>${p ? '<button type="button" class="lien" data-supprimer>Supprimer</button>' : ''}</p></form>`
  }
  $('#delegations').innerHTML = bloc('Sections de France', 'france') + bloc('Autres pays', 'pays')
  if (!fiches) return
  $('#points').innerHTML = points.map(fiche).join('') + fiche()
  for (const f of $('#points').querySelectorAll('form')) telephones.set(f, champTelephone(f.elements.telephone))
}
const telephones = new WeakMap()
/** « fiches » : redessine aussi les points focaux, ce qui efface une saisie en cours. */
const chargerDelegations = async (fiches = true) => montrerDelegations(await api('/admin/delegations'), fiches)
const rencontres = d => d.articles.filter(a => a.genre === 'rencontre').map(a => rencontre(a, d.stocks.find(s => s.sku === a.id))).join('') + rencontre()
function rencontre(a, s) {
  const i = a?.infos || {}, x = (nom, label, type, val, plus = '') => `<label>${label}<input name="${nom}" type="${type}" value="${esc(val)}" ${plus}></label>`
  return `<form class="brouillon" data-rencontre="${esc(a?.id)}"><h3>${a ? esc(a.nom) + (a.actif ? '' : ' (brouillon)') : 'Ajouter un rendez-vous'}</h3>${a ? `<p>${s.vendu} place(s) réservée(s)</p>` : ''}<div class="champs">
    ${x('nom', 'Titre', 'text', a?.nom, 'maxlength="120" required')}${x('lieu', 'Lieu', 'text', i.lieu, 'maxlength="160"')}${x('jour', 'Date', 'date', i.jour, 'required')}${x('capacite', 'Nombre de places', 'number', s?.capacite, 'min="0" required')}${x('debut', 'Début', 'time', i.debut)}${x('fin', 'Fin', 'time', i.fin)}
    <label class="tout">Description<input name="texte" maxlength="400" value="${esc(i.texte)}"></label></div>
    <p><label class="case"><input type="checkbox" name="actif"${a?.actif ? ' checked' : ''}><span>Publié</span></label></p><button class="bouton ${a ? 'vert' : 'contour'}">${a ? 'Enregistrer' : 'Ajouter'}</button></form>`
}
function montrerStripe(s) {
  const bouton = t => `<p><button type="button" class="bouton vert" data-stripe>${t}</button></p>`
  $('#stripe').innerHTML = '<h2>Paiement Stripe</h2>' + (
    !s.cle ? `<p>Paiement simulé. ${{ reelle: 'La clé enregistrée est une clé réelle : en démonstration, seule une clé de test (sk_test_…) est acceptée.', publique: 'La clé enregistrée est la clé publique (pk_…) : il faut la clé secrète (sk_test_…).', format: 'La valeur enregistrée n’est pas une clé secrète Stripe : elle doit commencer par sk_test_.' }[s.refus] || 'Aucune clé Stripe : ajoutez STRIPE_SECRET_KEY (sk_test_…) dans Netlify, puis redéployez.'}</p>`
    : !s.valide ? `<p class="message erreur">La clé Stripe ne fonctionne pas : ${esc(s.erreur)}</p>`
    : `<p><b>${s.test ? 'Connecté en mode test : aucune somme réelle.' : 'Connecté en production : paiements réels.'}</b>${s.compte ? `<br>Compte Stripe : ${esc(s.compte)}. Vérifiez que c’est bien celui qui doit encaisser.` : ''}</p>` + (
      !s.webhook ? '<p>Activez les notifications pour que les billets partent même si l’acheteur ferme la page après le paiement.</p>' + bouton('Activer les notifications')
      : s.joignable ? '<p>Notifications actives.</p>'
      : '<p class="message erreur">Notifications activées, mais Stripe ne peut pas joindre le site.</p><p>C’est normal tant que le site est protégé par mot de passe. Les paiements sont alors confirmés au retour de l’acheteur, ou par une vérification toutes les 15 minutes.</p>' + bouton('Réactiver les notifications')))
}
async function chercher(q) {
  const l = await api(`/admin/commandes?q=${encodeURIComponent(q)}`)
  $('#commandes').innerHTML = l.length ? `<table><thead><tr><th>Commande</th><th>Client</th><th>Contenu</th><th>Total</th><th>Suivi</th></tr></thead><tbody>${l.map(c => `<tr><td>${esc(c.id)}<br>${new Date(c.cree_le).toLocaleDateString('fr-FR')}</td><td>${esc(c.prenom)} ${esc(c.nom)}<br>${esc(c.courriel)}</td><td>${c.lignes.map(x => `${x.quantite} × ${esc(x.nom)}${x.detail ? ` (${esc(x.detail)})` : ''}`).join('<br>')}${c.adresse ? `<br>Livraison : ${esc(c.adresse.cp)} ${esc(c.adresse.ville)}` : ''}</td><td>${euros(c.total)}</td>
    <td>${c.statut === 'remboursee' ? 'Remboursée' : `<label class="case"><input type="checkbox" data-traitee="${esc(c.id)}"${c.traitee_le ? ' checked' : ''}><span>Articles remis ou expédiés</span></label><button type="button" class="lien" data-courriel="${esc(c.id)}">${c.courriel_le ? 'Renvoyer l’e-mail' : 'Envoyer l’e-mail'}</button>`}</td></tr>`).join('')}</tbody></table>` : '<p>Aucune commande.</p>'
}
T.addEventListener('submit', async e => {
  e.preventDefault()
  const f = e.target
  if (f.id === 'recherche') return chercher(f.q.value)
  if (f.id === 'oubli') {
    try { await api('/admin/inscrits/effacer', 'POST', { courriel: f.courriel.value }); f.reset(); dire('Adresse effacée.') } catch (err) { dire(err.message) }
    return
  }
  if ('point' in f.dataset) {
    const v = n => f.elements[n].value
    try { await api('/admin/points-focaux', 'POST', { id: f.dataset.point || undefined, nom: v('nom'), ville: v('ville'), telephone: telephones.get(f).lire(), courriel: v('courriel'), perimetre: v('perimetre'), autresPays: f.elements.autresPays.checked }); await chargerDelegations(); dire('Enregistré.') } catch (err) { dire(err.message) }
    return
  }
  if ('rencontre' in f.dataset) {
    const v = n => f.elements[n].value
    try {
      await api('/admin/rencontres', 'POST', { id: f.dataset.rencontre || undefined, nom: v('nom'), lieu: v('lieu'), jour: v('jour'), capacite: Number(v('capacite')), debut: v('debut'), fin: v('fin'), texte: v('texte'), actif: f.elements.actif.checked })
      $('#rencontres').innerHTML = rencontres(await api('/admin/synthese')); dire('Enregistré.')
    } catch (err) { dire(err.message) }
    return
  }
  try {
    await api('/admin/reglages', 'PATCH', { phase: f.phase.value, date: f.date.value && f.heure.value ? `${f.date.value}T${f.heure.value}` : f.date.value, lieu: f.lieu.value, adresse: f.adresse.value, acces: f.acces.value, creditSalle: f.creditSalle.value, live: f.live.value, deroule: f.deroule.value, fraisPort: Math.round(f.port.value * 100) })
    dire('Enregistré. Visible sur le site en moins d’une minute.')
  } catch (err) { dire(err.message) }
})
T.addEventListener('change', async e => {
  const a = e.target.closest('[data-article]'), s = e.target.closest('[data-sku]'), t = e.target.dataset.traitee, g = e.target.closest('[data-delegation]')
  const nombre = e.target.type === 'number' && (a || s)
  if (nombre && !e.target.value) { e.target.value = e.target.defaultValue; return dire('Indiquez un nombre. La valeur précédente est conservée.') }
  try {
    if (a) await api(`/admin/articles/${a.dataset.article}`, 'PATCH', { prix: Math.round(a.querySelector('[type=number]').value * 100), actif: a.querySelector('[type=checkbox]').checked })
    else if (s) await api(`/admin/stocks/${encodeURIComponent(s.dataset.sku)}`, 'PATCH', { capacite: Number(e.target.value) })
    else if (g) { await api(`/admin/delegations/${g.dataset.delegation}`, 'PATCH', { statut: g.querySelector('[name=statut]').value, point: g.querySelector('[name=point]').value }); await chargerDelegations(false); $(`[data-delegation="${g.dataset.delegation}"] [name=${e.target.name}]`)?.focus() }
    else if (t) await api(`/admin/commandes/${t}/traitee`, 'POST', { traitee: e.target.checked })
    else return
    if (nombre) e.target.defaultValue = e.target.value
    dire('Enregistré.')
  } catch (err) {
    dire(err.message)
    if (nombre) e.target.value = e.target.defaultValue
    else if (e.target.type === 'checkbox') e.target.checked = !e.target.checked
    else if (g) chargerDelegations(false).catch(() => {})
  }
})
T.addEventListener('click', async e => {
  const id = e.target.dataset.courriel
  if ('supprimer' in e.target.dataset && confirm('Supprimer ce point focal ? Ses délégations devront être réattribuées.'))
    try { await api(`/admin/points-focaux/${e.target.closest('form').dataset.point}`, 'DELETE'); await chargerDelegations(); dire('Supprimé.') } catch (err) { dire(err.message) }
  if (e.target.dataset.effacer && confirm('Effacer définitivement cette demande et les coordonnées du chef de délégation ?'))
    try { await api(`/admin/delegations/${e.target.dataset.effacer}`, 'DELETE'); await chargerDelegations(false); dire('Effacé.') } catch (err) { dire(err.message) }
  if ('stripe' in e.target.dataset) {
    e.target.disabled = true
    try { montrerStripe(await api('/admin/stripe', 'POST')); dire('Notifications activées.') } catch (err) { dire(err.message); e.target.disabled = false }
  }
  if (id) try { await api(`/admin/commandes/${id}/courriel`, 'POST'); dire('E-mail envoyé.') } catch (err) { dire(err.message) }
})
panne(ouvrir)
