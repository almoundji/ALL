import { $, api, esc, euros, panne } from './commun.js'
import { paysDe } from './telephone.js'
const nb = n => n.toLocaleString('fr-FR'), Z = $('#ventes')
const jour = (j, o = { day: 'numeric', month: 'short' }) => new Date(j + 'T00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o })
const pluriel = (n, mot) => `${nb(n)} ${mot}${n > 1 ? 's' : ''}`
let demande = 0, donnees

/** Tableau avec une barre proportionnelle à la quantité. « colonnes » : intitulé et valeur, la quantité en premier. */
const VENTES = [['Vendus', x => nb(x.quantite)], ['Montant', x => euros(x.montant)]]
function table(l, titre, colonnes = VENTES, vide = 'Aucune vente sur cette période.') {
  if (!l.some(x => x.quantite)) return `<p>${vide}</p>`
  const max = Math.max(...l.map(x => x.quantite))
  return `<table class="barres"><thead><tr><th>${titre}</th><th><span class="lecteur">Proportion</span></th>${colonnes.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${l.map(x => `<tr><td>${esc(x.nom)}</td><td><i style="width:${x.quantite / max * 100}%"></i></td>${colonnes.map(c => `<td>${c[1](x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}
/** Graduation ronde au-dessus du maximum. */
const plafond = m => { const p = 10 ** Math.floor(Math.log10(m)); return [1, 2, 4, 5, 10].map(k => k * p).find(v => v >= m) }

function graphique(l) {
  const g = $('#graphique')
  if (!l.some(j => j.total)) { g.innerHTML = '<p>Aucune vente sur cette période.</p>'; return }
  const haut = plafond(Math.max(...l.map(j => j.total)) / 100) * 100, pas = Math.ceil(l.length / 6)
  g.innerHTML = `<div class="trace" tabindex="0" role="group" aria-label="Montant des ventes par jour. Flèches gauche et droite pour lire chaque jour.">
    ${[1, .5, 0].map(k => `<span class="trait" style="bottom:${k * 100}%"><small>${euros(haut * k)}</small></span>`).join('')}
    <div class="colonnes">${l.map((j, i) => `<div data-i="${i}"><i style="height:${j.total / haut * 100}%"></i>${i % pas === 0 ? `<small>${jour(j.jour)}</small>` : ''}</div>`).join('')}</div><div class="bulle" role="status" hidden></div></div>`
  const trace = g.firstElementChild, bulle = trace.querySelector('.bulle'), cols = [...trace.querySelectorAll('[data-i]')]
  let actif = -1
  const montrer = i => {
    cols[actif]?.classList.remove('vu'); actif = i; bulle.hidden = i < 0
    if (i < 0) return
    const j = l[i], c = cols[i]; c.classList.add('vu')
    bulle.innerHTML = `<b>${euros(j.total)}</b><span>${jour(j.jour, { weekday: 'long', day: 'numeric', month: 'long' })}</span><span>${pluriel(j.commandes, 'commande')}, ${pluriel(j.billets, 'billet')}</span>`
    const x = c.offsetLeft + c.parentElement.offsetLeft + c.offsetWidth / 2
    bulle.style.left = `${Math.max(0, Math.min(x - bulle.offsetWidth / 2, trace.clientWidth - bulle.offsetWidth))}px`
  }
  trace.addEventListener('pointermove', e => { const c = e.target.closest('[data-i]'); if (c && +c.dataset.i !== actif) montrer(+c.dataset.i) })
  trace.addEventListener('pointerleave', () => montrer(-1))
  trace.addEventListener('blur', () => montrer(-1))
  trace.addEventListener('keydown', e => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (d) { e.preventDefault(); montrer(actif < 0 ? (d > 0 ? 0 : l.length - 1) : Math.max(0, Math.min(l.length - 1, actif + d))) }
  })
}

function afficher(d) {
  const reste = s => Math.max(0, s.capacite - s.vendu - s.reserve), places = d.stocks.filter(s => s.genre === 'place')
  $('#places').innerHTML = `<div class="defile"><table class="barres"><thead><tr><th>Tarif</th><th><span class="lecteur">Remplissage</span></th><th>Restantes</th><th>Vendues</th><th>En paiement</th></tr></thead><tbody>${places.map(s => `<tr><td>${esc(s.nom)}</td><td><div class="jauge"><i style="width:${s.capacite ? Math.min(100, s.vendu / s.capacite * 100) : 0}%"></i></div></td><td><b>${nb(reste(s))}</b></td><td>${nb(s.vendu)} sur ${nb(s.capacite)}</td><td>${nb(s.reserve)}</td></tr>`).join('')}</tbody></table></div>`
  const bas = d.stocks.filter(s => s.capacite && reste(s) <= s.capacite * .1)
  $('#alertes').innerHTML = bas.length ? `<b>Bientôt épuisé ou épuisé :</b> ${bas.map(s => `${esc(s.nom)}${s.taille ? ` ${esc(s.taille)}` : ''} (${nb(reste(s))})`).join(', ')}.` : ''
  const c = (v, t, plus = '') => `<div><b>${v}</b>${t}${plus && `<br><small>${plus}</small>`}</div>`
  $('#chiffres').innerHTML = c(euros(d.total), 'de ventes', d.precedent === null ? `depuis le ${jour(d.debut)}` : `${euros(d.precedent)} les ${d.jours.length} jours précédents`)
    + c(nb(d.billets), d.billets > 1 ? 'billets vendus' : 'billet vendu', `${euros(d.totalBilletterie)}, packs compris`)
    + c(nb(d.commandes), d.commandes > 1 ? 'commandes payées' : 'commande payée', d.commandes ? `${euros(Math.round(d.total / d.commandes))} en moyenne` : '')
    + c(euros(d.totalBoutique), 'de boutique', `${euros(d.port)} de livraison en plus`)
  $('#rembourses').textContent = d.remboursees ? `${pluriel(d.remboursees, 'commande')} remboursée${d.remboursees > 1 ? 's' : ''} sur la période, pour ${euros(d.rembourse)}, non comptée${d.remboursees > 1 ? 's' : ''} ci-dessus.` : ''
  graphique(d.jours)
  $('#t-jours').innerHTML = `<table><thead><tr><th>Jour</th><th>Ventes</th><th>Commandes</th><th>Billets</th></tr></thead><tbody>${[...d.jours].reverse().map(j => `<tr><td>${jour(j.jour, { weekday: 'short', day: 'numeric', month: 'long' })}</td><td>${euros(j.total)}</td><td>${j.commandes}</td><td>${j.billets}</td></tr>`).join('')}</tbody></table>`
  $('#t-tarifs').innerHTML = table(d.tarifs, 'Tarif')
  $('#t-packs').innerHTML = table(d.packs, 'Pack')
  $('#t-boutique').innerHTML = table(d.boutique, 'Article')
  $('#t-pays').innerHTML = table(regrouper(d.indicatifs, x => paysDe(x.debut) || 'Non renseigné', ['montant', 'quantite']), 'Pays', [['Commandes', VENTES[0][1]], VENTES[1]])
  delegations(d)
}

/** Additionne les lignes qui portent le même nom, sans tenir compte des accents ni des majuscules. */
function regrouper(l, nommer, champs) {
  const m = new Map()
  for (const x of l) {
    const nom = nommer(x).trim(), cle = nom.normalize('NFD').replace(/[^\p{L}\d]/gu, '').toLowerCase(), g = m.get(cle) ?? m.set(cle, { nom, quantite: 0 }).get(cle)
    for (const c of champs) g[c] = (g[c] || 0) + x[c]
  }
  return [...m.values()].sort((a, b) => b.quantite - a.quantite)
}
const ETATS = { nouvelle: 'Nouvelles', en_cours: 'En cours', confirmee: 'Confirmées', refusee: 'Refusées' }, ZONES = { paris: 'Paris', banlieue: 'Banlieue', indifferent: 'Sans préférence' }
function delegations(d) {
  const toutes = d.delegations.map(x => ({ ...x, quantite: x.personnes, groupes: 1 })), l = toutes.filter(x => x.statut !== 'refusee'), somme = c => l.reduce((s, x) => s + x[c], 0)
  const sans = l.filter(x => !x.suivie).length, reservees = d.rencontres.reduce((s, r) => s + r.vendu, 0), vide = 'Aucune demande pour l’instant.'
  const c = (v, t, plus) => `<div><b>${nb(v)}</b>${t}<br><small>${plus}</small></div>`
  $('#c-delegations').innerHTML = c(l.length, l.length > 1 ? 'délégations' : 'délégation', sans ? `${sans} sans point focal` : 'refusées non comptées')
    + c(somme('personnes'), 'personnes attendues', `${nb(l.filter(x => x.statut === 'confirmee').reduce((s, x) => s + x.personnes, 0))} confirmées`)
    + c(somme('lits'), 'lits demandés', 'Paris et banlieue') + c(reservees, 'réservations gratuites', pluriel(d.rencontres.length, 'rendez-vous').replace(/ss$/, 's'))
  const colonnes = [['Personnes', x => nb(x.quantite)], ['Lits', x => nb(x.lits)]], champs = ['quantite', 'lits', 'groupes']
  $('#t-origines').innerHTML = table(regrouper(l, x => x.genre === 'france' ? 'France' : x.pays, champs), 'Pays', [['Délég.', x => nb(x.groupes)], ...colonnes], vide)
  $('#t-sections').innerHTML = table(regrouper(l.filter(x => x.genre === 'france'), x => x.delegation, champs), 'Section', colonnes, vide)
  $('#t-suivi').innerHTML = table(Object.entries(ETATS).map(([k, nom]) => { const g = toutes.filter(x => x.statut === k); return { nom, quantite: g.length, personnes: g.reduce((s, x) => s + x.personnes, 0) } }), 'État', [['Demandes', x => nb(x.quantite)], ['Personnes', x => nb(x.personnes)]], vide)
  $('#t-zones').innerHTML = table(Object.entries(ZONES).map(([k, nom]) => ({ nom, quantite: l.filter(x => x.zone === k).reduce((s, x) => s + x.lits, 0) })), 'Zone', [['Lits', x => nb(x.quantite)]], 'Aucun lit demandé pour l’instant.')
  $('#t-rencontres').innerHTML = table(d.rencontres.map(r => ({ nom: `${r.nom}${r.jour ? `, ${jour(r.jour)}` : ''}`, quantite: r.vendu, r })), 'Rendez-vous', [['Réservées', x => `${nb(x.quantite)} sur ${nb(x.r.capacite)}`], ['Entrées', x => nb(x.r.entres)]], d.rencontres.length ? 'Aucune réservation pour l’instant.' : 'Aucun rendez-vous publié pour l’instant.')
}

async function charger() {
  const n = ++demande, zone = $('#periode')
  zone.classList.add('charge')
  try {
    const d = await api(`/admin/ventes?jours=${Z.querySelector('[name=jours]:checked').value}`)
    if (n !== demande) return
    // Rien de neuf : on ne redessine pas, pour ne pas interrompre la lecture.
    if (JSON.stringify(d) !== donnees) { afficher(d); donnees = JSON.stringify(d) }
    $('#maj').textContent = `Mis à jour à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')}. ${d.enPaiement ? `${pluriel(d.enPaiement, 'commande')} en cours de paiement.` : ''}`
  } finally { if (n === demande) zone.classList.remove('charge') }
}
const actualiser = () => charger().catch(e => { $('#maj').textContent = `Mise à jour impossible : ${e.message}` })
panne(async () => {
  const { role } = await api('/session')
  if (role !== 'admin') { $('#refus').hidden = false; return }
  Z.hidden = false
  await charger()
  Z.querySelector('.filtre').addEventListener('change', actualiser)
  setInterval(() => { if (!document.hidden) actualiser() }, 60000)
})
