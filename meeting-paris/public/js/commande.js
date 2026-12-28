import { $, api, dateLieu, ecrirePanier, esc, euros } from './commun.js'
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
  if (c.statut === 'remboursee') { $('#etat').textContent = `La commande ${c.id} a été remboursée. Ses billets ne sont plus valables.` } else {
    if (sessionStorage.getItem('vide') !== c.id) { ecrirePanier([]); sessionStorage.setItem('vide', c.id) }
    $('#titre').textContent = `Merci ${c.prenom} !`
    $('#etat').textContent = `Commande ${c.id} confirmée. ${c.courrielEnvoye ? `Un e-mail a été envoyé à ${c.courriel}.` : 'Conservez cette page : enregistrez-la ou imprimez vos billets.'}`
  }
  const actifs = c.billets.filter(b => !b.annule)
  $('#outils').hidden = !actifs.length
  $('#billets').innerHTML = actifs.map(b => `<article class="billet${b.place === 'VIP' ? ' vip' : ''}"><div><img src="/images/logo-blanc.png" alt="Pastef"><div><h2>${esc(b.place)}</h2><p><b>${esc(b.porteur)}</b></p><p>${esc(dateLieu(c.evenement))}</p></div>
    <p>${b.contenu.length ? `À retirer sur place : ${esc(b.contenu.map(x => x.nom).join(', '))}${b.taille ? ` (taille ${esc(b.taille)})` : ''}` : esc(b.pack)}</p></div><div class="qr">${b.qr}${esc(b.id)}${c.demo ? '<br>Démonstration' : ''}</div></article>`).join('')
  $('#detail').innerHTML = `<h2>Récapitulatif</h2>${c.lignes.map(l => `<p class="ligne-total"><span>${l.quantite} × ${esc(l.nom)}${l.detail ? `, ${esc(l.detail)}` : ''}</span><span>${euros(l.prix * l.quantite)}</span></p>`).join('')}${c.fraisPort ? `<p class="ligne-total"><span>Livraison</span><span>${euros(c.fraisPort)}</span></p>` : ''}<p class="total"><span>Total payé</span><b>${euros(c.total)}</b></p>
    ${c.lignes.some(l => l.genre === 'produit') ? `<p>${c.adresse ? `Articles livrés au ${esc([c.adresse.rue, c.adresse.complement, `${c.adresse.cp} ${c.adresse.ville}`].filter(Boolean).join(', '))}.` : `Articles à retirer sur place, avec la référence ${esc(c.id)}.`}</p>` : ''}`
  if (c.evenement.date && actifs.length) {
    $('#agenda').hidden = false
    $('#agenda').onclick = () => {
      const s = x => String(x).replace(/([\\,;])/g, '\\$1').replace(/\n/g, ' '), d = c.evenement.date.replace(/[-:]/g, '') + '00'
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tera Meeting Pastef France//FR', 'BEGIN:VEVENT', `UID:${c.id}@meeting-pastef-france`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;TZID=Europe/Paris:${d}`, 'DURATION:PT4H', 'SUMMARY:Tera Meeting Pastef France', `LOCATION:${s([c.evenement.lieu, c.evenement.adresse].filter(Boolean).join(', '))}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: 'tera-meeting-pastef-france.ics' })
      a.click()
    }
  }
}
$('#imprimer').addEventListener('click', () => print())
addEventListener('hashchange', () => location.reload())
charger()
