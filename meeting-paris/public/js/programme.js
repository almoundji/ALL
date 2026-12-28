import { $, api, captcha, catalogue, dateLieu, esc, message, options, quandRencontre } from './commun.js'
const zone = $('#programme'), dlg = $('#reservation'), f = dlg.querySelector('form'), msg = f.querySelector('.message')
const c = await catalogue().catch(e => { zone.textContent = e.message })
if (c) {
  const e = c.evenement
  const liste = c.articles.filter(a => a.genre === 'rencontre').map(a => ({ ...a, tri: `${a.jour}T${a.debut || ''}`, quand: quandRencontre(a), reste: a.stocks[0]?.reste ?? 0 }))
  liste.push({ meeting: true, nom: 'Tera Meeting Pastef France', texte: e.deroule || 'Le grand meeting d’Ousmane Sonko à Paris.', jour: e.date?.split('T')[0], tri: e.date || '9', quand: dateLieu(e) })
  liste.sort((a, b) => a.tri < b.tri ? -1 : 1)
  const date = (j, o) => j ? new Date(j + 'T00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o }) : ''
  zone.innerHTML = liste.map((r, i) => `<article class="rdv${r.meeting ? ' principal' : ''}"><div class="jour">${r.jour ? `<span>${date(r.jour, { weekday: 'long' })}</span><b>${date(r.jour, { day: 'numeric' })}</b><span>${date(r.jour, { month: 'long' })}</span>` : '<span>Date à venir</span>'}</div>
    <div class="corps"><h2>${esc(r.nom)}</h2><p><b>${esc(r.quand)}</b></p><p>${esc(r.texte)}</p>${!r.meeting && r.reste && r.reste <= 20 ? `<p class="reste">Plus que ${r.reste} places</p>` : ''}
    ${r.meeting ? '<p><a href="/direct">Suivre le live</a></p>' : ''}${r.meeting ? c.phase === 'ouverte' ? '<a class="bouton verre" href="/billetterie">Réserver ma place</a>' : c.phase === 'annonce' ? '<a class="bouton verre" href="/#alerte">Être prévenu de l’ouverture</a>' : '<p>Les ventes sont terminées.</p>'
      : r.reste ? `<button type="button" class="bouton vert" data-i="${i}">Réserver, entrée gratuite</button>` : '<p class="reste">Complet</p>'}</div></article>`).join('')

  let choisi, robot
  const noms = () => {
    const avant = [...document.querySelectorAll('[name=porteur]')].map(x => x.value)
    $('#r-noms').innerHTML = Array.from({ length: Number($('#r-nombre').value) - 1 }, (_, i) => `<label>Nom de l’accompagnant ${i + 1}<input name="porteur" minlength="2" maxlength="120" required value="${esc(avant[i])}"></label>`).join('')
  }
  $('#r-nombre').addEventListener('change', noms)
  zone.addEventListener('click', async ev => {
    const i = ev.target.dataset.i; if (!i) return
    choisi = liste[i]
    $('#r-titre').textContent = choisi.nom; $('#r-quand').textContent = choisi.quand
    $('#r-nombre').innerHTML = options(Math.min(c.maxReservation, choisi.reste)); noms(); message(msg, '')
    dlg.showModal()
    try { robot ??= await captcha(f.querySelector('.captcha'), c.turnstile) } catch (err) { message(msg, err.message, true) }
  })
  dlg.querySelector('.fermer').addEventListener('click', () => dlg.close())
  f.addEventListener('submit', async ev => {
    ev.preventDefault()
    const b = f.querySelector('.bouton'), v = n => f.elements[n].value
    b.disabled = true; message(msg, '')
    try {
      const { url } = await api('/reservations', 'POST', {
        rencontre: choisi.id, porteurs: [`${v('prenom')} ${v('nom')}`, ...[...document.querySelectorAll('[name=porteur]')].map(x => x.value)],
        contact: { prenom: v('prenom'), nom: v('nom'), courriel: v('courriel') }, consentement: f.consentement.checked, captcha: robot?.jeton(),
      })
      location.href = url
    } catch (err) { message(msg, err.message, true); robot?.refaire(); b.disabled = false }
  })
}
