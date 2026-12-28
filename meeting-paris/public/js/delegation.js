import { $, api, captcha, catalogue, esc, message } from './commun.js'
import { champTelephone } from './telephone.js'
const f = $('#delegation'), msg = f.querySelector('.message'), v = n => f.elements[n].value, tel = champTelephone(f.telephone)
f.pays.addEventListener('change', () => tel.proposer(v('pays')))
f.hebergement.addEventListener('change', () => {
  const oui = f.hebergement.checked
  $('#hebergement').hidden = !oui
  for (const n of ['lits', 'arrivee', 'depart']) { f.elements[n].required = oui; f.elements[n].disabled = !oui }
  if (oui && !v('lits')) f.lits.value = v('personnes')
})
f.arrivee.min = f.depart.min = new Date().toLocaleDateString('sv-SE')
f.arrivee.addEventListener('change', () => f.depart.min = v('arrivee') || f.arrivee.min)
f.addEventListener('change', e => {
  if (e.target.name !== 'genre') return
  const france = v('genre') === 'france'
  $('#l-nom').textContent = france ? 'Nom de la section' : 'Nom de la délégation'
  $('#b-pays').hidden = france; f.pays.required = !france; f.pays.disabled = france
  tel.proposer(france ? 'France' : v('pays'))
})
let robot
catalogue().then(c => captcha(f.querySelector('.captcha'), c.turnstile)).then(r => robot = r).catch(e => message(msg, e.message, true))
f.addEventListener('submit', async e => {
  e.preventDefault()
  const b = f.querySelector('.bouton'); b.disabled = true; message(msg, '')
  try {
    const { id } = await api('/delegations', 'POST', {
      genre: v('genre'), delegation: v('delegation'), ville: v('ville'), pays: v('pays'), personnes: Number(v('personnes')),
      chef: { prenom: v('prenom'), nom: v('nom'), courriel: v('courriel'), telephone: tel.lire() },
      hebergement: f.hebergement.checked, zone: v('zone'), lits: Number(v('lits')), arrivee: v('arrivee'), depart: v('depart'),
      message: v('message'), consentement: f.consentement.checked, captcha: robot?.jeton(),
    })
    $('#merci').innerHTML = `<h2>Demande envoyée</h2><p>Référence : <b>${esc(id)}</b>. Notez-la. L’équipe recontactera le chef de délégation. Rien n’est encore réservé.</p>`
    f.hidden = true; $('.intro').hidden = true; $('#merci').hidden = false; $('#merci').focus()
  } catch (err) { message(msg, err.message, true); robot?.refaire(); b.disabled = false }
})
