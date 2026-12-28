import { $, api, dateLieu, ecrirePanier, esc, euros, quandRencontre } from './commun.js'
// Le jeton est dans le fragment (#) : il n'est jamais transmis dans l'adresse aux serveurs ni aux journaux.
const [id, jeton] = location.hash.slice(1).split('.')
const lire = () => api(`/commandes/${encodeURIComponent(id || 'x')}`, 'GET', null, { authorization: `Bearer ${jeton}` })
let essais = 0
async function charger() {
  let c
  try { c = await lire() } catch (e) { $('#etat').textContent = e.message; return }
  if (c.statut === 'en_attente') {
    $('#etat').textContent = essais < 20 ? 'Confirmation du paiement en cours…' : 'Le paiement n’est pas encore confirmé. Vous recevrez un e-mail dès qu’il le sera.'
    if (essais++ < 20) setTimeout(charger, 3000)
    return
  }
  if (c.statut === 'expiree') { $('#etat').textContent = 'Cette commande n’a pas été payée à temps. Aucun billet n’a été émis.'; return }
  if (c.statut === 'remboursee') { $('#etat').textContent = c.total ? `La commande ${c.id} a été remboursée. Ses billets ne sont plus valables.` : `La réservation ${c.id} est annulée.` } else {
    // Le panier n'est vidé qu'à la première visite : rouvrir ce lien plus tard ne touche pas un nouvel achat.
    const vues = (localStorage.getItem('vues') || '').split(' ')
    if (c.total && !vues.includes(c.id)) { ecrirePanier([]); localStorage.setItem('vues', [...vues.slice(-20), c.id].join(' ')) }
    $('#titre').textContent = `Merci ${c.prenom} !`
    $('#etat').textContent = `${c.total ? 'Commande' : 'Réservation'} ${c.id} confirmée. ${c.courrielEnvoye ? `Un e-mail a été envoyé à ${c.courriel}.` : 'Conservez cette page : enregistrez-la ou imprimez vos billets.'}`
  }
  const actifs = c.billets.filter(b => !b.annule)
  $('#outils').hidden = !actifs.length
  $('#billets').innerHTML = actifs.map(b => `<article class="billet${b.place === 'VIP' ? ' vip' : ''}"><div><img src="/images/logo-blanc.png" alt="Pastef"><div><h2>${esc(b.place)}</h2><p><b>${esc(b.porteur)}</b></p><p>${esc(b.rencontre ? quandRencontre(b.rencontre) : dateLieu(c.evenement))}</p></div>
    <p>${b.contenu.length ? `À retirer sur place : ${esc(b.contenu.map(x => x.nom).join(', '))}${b.taille ? ` (taille ${esc(b.taille)})` : ''}` : esc(b.pack || 'Entrée gratuite')}</p></div><div class="qr">${b.qr}${esc(b.id)}${c.demo ? '<br>Démonstration' : ''}</div></article>`).join('')
  $('#annuler').hidden = !!c.total || c.statut !== 'payee'
  $('#annuler').onclick = async () => {
    if (!confirm('Annuler cette réservation ? Vos places seront proposées à d’autres personnes.')) return
    try { await api(`/commandes/${id}/annuler`, 'POST', {}, { authorization: `Bearer ${jeton}` }); location.reload() } catch (e) { $('#etat').textContent = e.message }
  }
  if (c.total) $('#detail').innerHTML = `<h2>Récapitulatif</h2>${c.lignes.map(l => `<p class="ligne-total"><span>${l.quantite} × ${esc(l.nom)}${l.detail ? `, ${esc(l.detail)}` : ''}</span><span>${euros(l.prix * l.quantite)}</span></p>`).join('')}${c.fraisPort ? `<p class="ligne-total"><span>Livraison</span><span>${euros(c.fraisPort)}</span></p>` : ''}<p class="total"><span>Total payé</span><b>${euros(c.total)}</b></p>
    ${c.lignes.some(l => l.genre === 'produit') ? `<p>${c.adresse ? `Articles livrés au ${esc([c.adresse.rue, c.adresse.complement, `${c.adresse.cp} ${c.adresse.ville}`].filter(Boolean).join(', '))}.` : `Articles à retirer sur place, avec la référence ${esc(c.id)}.`}</p>` : ''}`
  const rdv = c.billets.find(b => b.rencontre), r = rdv?.rencontre
  const ev = r ? { date: r.jour + (r.debut ? `T${r.debut}` : ''), lieu: r.lieu, nom: rdv.place } : { ...c.evenement, nom: 'Tera Meeting Pastef France' }
  if (ev.date && actifs.length) {
    $('#agenda').hidden = false
    $('#agenda').onclick = () => {
      const s = x => String(x).replace(/([\\,;])/g, '\\$1').replace(/\n/g, ' '), d = ev.date.replace(/[-:]/g, ''), heure = d.includes('T')
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tera Meeting Pastef France//FR', 'BEGIN:VEVENT', `UID:${c.id}@meeting-pastef-france`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, ...(heure ? [`DTSTART;TZID=Europe/Paris:${d}00`, ...(r?.fin ? [`DTEND;TZID=Europe/Paris:${`${r.jour}T${r.fin}`.replace(/[-:]/g, '')}00`] : [])] : [`DTSTART;VALUE=DATE:${d}`]), `SUMMARY:${s(ev.nom)}`, `LOCATION:${s([ev.lieu, ev.adresse].filter(Boolean).join(', '))}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: 'tera-meeting-pastef-france.ics' })
      a.click()
    }
  }
}
$('#imprimer').addEventListener('click', () => print())
addEventListener('hashchange', () => location.reload())
charger()
