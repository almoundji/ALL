import { $, api, esc, euros, message } from './commun.js'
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
  const d = await api('/admin/synthese'), r = d.reglages, v = d.ventes, max = Math.max(1, ...d.jours.map(j => j.total))
  T.innerHTML = `
  ${d.manquants.length ? `<p class="note">Vente impossible, réglages Netlify manquants : ${d.manquants.join(', ')}.</p>` : ''}
  ${v.surbooking ? `<p class="note">${v.surbooking} commande(s) payée(s) après expiration dépassent le stock : à vérifier.</p>` : ''}
  ${v.sans_courriel ? `<p class="note">${v.sans_courriel} commande(s) payée(s) sans e-mail de confirmation envoyé.</p>` : ''}
  <div class="chiffres"><div><b>${euros(v.total)}</b>encaissés</div><div><b>${v.commandes}</b>commandes payées</div><div><b>${d.affluence.billets}</b>billets émis, ${d.affluence.entres} entrées</div><div><b>${d.inscrits}</b>inscrits à l’alerte</div></div>
  <form class="panneau" id="reglages"><h2>Meeting</h2><div class="champs">
    <label>État des ventes<select name="phase">${Object.entries(PHASES).map(([k, t]) => `<option value="${k}"${k === r.phase ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Date et heure (Paris)<input type="datetime-local" name="date" value="${esc(r.evenement.date)}"></label>
    <label>Salle<input name="lieu" maxlength="160" value="${esc(r.evenement.lieu)}"></label>
    <label>Adresse<input name="adresse" maxlength="160" value="${esc(r.evenement.adresse)}"></label>
    <label>Frais de livraison (€)<input name="port" type="number" min="0" step="0.01" value="${r.frais_port / 100}"></label></div>
    <p><button class="bouton vert">Enregistrer</button></p></form>
  <div class="panneau"><h2>Prix</h2><div class="defile"><table><thead><tr><th>Article</th><th>Prix (€)</th><th>En vente</th></tr></thead><tbody>${d.articles.map(a => `<tr data-article="${esc(a.id)}"><td>${esc(a.nom)}${a.genre === 'pack' ? ' (supplément)' : ''}</td><td><input type="number" min="0" step="0.01" value="${a.prix / 100}" aria-label="Prix de ${esc(a.nom)}"></td><td><input type="checkbox"${a.actif ? ' checked' : ''} aria-label="${esc(a.nom)} en vente"></td></tr>`).join('')}</tbody></table></div></div>
  <div class="panneau"><h2>Places et stocks</h2><div class="defile"><table><thead><tr><th>Article</th><th>Capacité</th><th>Vendus</th><th>En paiement</th><th></th></tr></thead><tbody>${d.stocks.map(s => `<tr data-sku="${esc(s.sku)}"><td>${esc(d.articles.find(a => a.id === s.article).nom)}${s.taille ? `, ${esc(s.taille)}` : ''}</td><td><input type="number" min="0" value="${s.capacite}" aria-label="Capacité"></td><td>${s.vendu}</td><td>${s.reserve}</td><td><div class="jauge"><i style="width:${Math.min(100, s.capacite ? s.vendu / s.capacite * 100 : 0)}%"></i></div></td></tr>`).join('')}</tbody></table></div></div>
  ${d.jours.length ? `<div class="panneau"><h2>Encaissements par jour</h2><div class="jours">${d.jours.map(j => `<div><span>${j.jour.slice(8)}/${j.jour.slice(5, 7)}</span><i style="width:${j.total / max * 100}%"></i><b>${euros(j.total)}</b></div>`).join('')}</div></div>` : ''}
  <div class="panneau"><h2>Commandes</h2><form id="recherche"><label>Référence, nom ou e-mail<input type="search" name="q"></label></form><div class="defile" id="commandes"></div></div>
  <div class="panneau"><h2>Exports</h2><p>Ces fichiers contiennent des données sensibles : ne les partagez pas par messagerie.</p><p class="actions">${['commandes', 'billets', 'inscrits'].map(x => `<a class="bouton contour" href="/api/admin/export/${x}">${x[0].toUpperCase() + x.slice(1)} (CSV)</a>`).join('')}</p></div>`
  chercher('')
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
  try {
    await api('/admin/reglages', 'PATCH', { phase: f.phase.value, date: f.date.value, lieu: f.lieu.value, adresse: f.adresse.value, fraisPort: Math.round(f.port.value * 100) })
    dire('Enregistré. Visible sur le site en moins d’une minute.')
  } catch (err) { dire(err.message) }
})
T.addEventListener('change', async e => {
  const a = e.target.closest('[data-article]'), s = e.target.closest('[data-sku]'), t = e.target.dataset.traitee
  try {
    if (a) await api(`/admin/articles/${a.dataset.article}`, 'PATCH', { prix: Math.round(a.querySelector('[type=number]').value * 100), actif: a.querySelector('[type=checkbox]').checked })
    else if (s) await api(`/admin/stocks/${encodeURIComponent(s.dataset.sku)}`, 'PATCH', { capacite: Number(e.target.value) })
    else if (t) await api(`/admin/commandes/${t}/traitee`, 'POST', { traitee: e.target.checked })
    else return
    dire('Enregistré.')
  } catch (err) { dire(err.message); afficher() }
})
T.addEventListener('click', async e => {
  const id = e.target.dataset.courriel
  if (id) try { await api(`/admin/commandes/${id}/courriel`, 'POST'); dire('E-mail envoyé.') } catch (err) { dire(err.message) }
})
ouvrir()
