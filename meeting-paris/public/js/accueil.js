import { $, api, captcha, catalogue, esc, euros, message, panne } from './commun.js'
import { dessin } from './dessins.js'
import { rebours } from './rebours.js'
import './teaser.js'
panne(async () => {
  const c = await catalogue()
  rebours($('#rebours'), c.evenement.date)
  const de = g => c.articles.filter(a => a.genre === g)
  $('#places').innerHTML = de('place').map(p => `<a class="place" href="/billetterie#${esc(p.id)}"><div><h3>${esc(p.nom)}</h3><p>${esc(p.texte)}</p></div><b>${euros(p.prix)}</b></a>`).join('')
  $('#vedettes').innerHTML = de('produit').slice(0, 4).map(p => `<div class="article">${dessin(p.dessin, esc(p.nom))}<div class="bas"><h3>${esc(p.nom)}</h3><span class="prix">${euros(p.prix)}</span></div></div>`).join('')
  const e = c.evenement, z = $('#salle')
  if (e.lieu) {
    z.hidden = false
    for (const [k, v] of Object.entries({ nom: e.lieu, adresse: e.adresse, acces: e.acces })) { const p = z.querySelector(`.${k}`); p.textContent = v || ''; p.hidden = !v }
    z.querySelector('a').href = `https://www.openstreetmap.org/search?query=${encodeURIComponent(e.adresse || e.lieu)}`
    // Photos facultatives : une image absente est simplement retirée.
    const photos = z.querySelector('.photos')
    photos.innerHTML = [1, 2].map(n => `<img src="/images/salle-${n}.jpg" alt="${n === 1 ? 'Scène et public dans la salle' : 'Intérieur du hall'}" loading="lazy">`).join('') + (e.creditSalle ? `<small>${esc(e.creditSalle)}</small>` : '')
    for (const i of photos.querySelectorAll('img')) i.addEventListener('error', () => { i.remove(); if (!photos.querySelector('img')) photos.remove() })
  }
  if (c.phase !== 'ouverte') {
    const r = $('#reserver')
    if (c.phase === 'annonce') { r.textContent = 'Être prévenu de l’ouverture'; r.href = '#alerte'; $('#alerte').hidden = false } else r.hidden = true
  }
  const f = $('#form-alerte'), zone = f.querySelector('.message')
  if (c.phase === 'annonce') {
    const robot = await captcha(f.querySelector('.captcha'), c.turnstile).catch(e => { message(zone, e.message, true); return { jeton: () => '', refaire() {} } })
    f.addEventListener('submit', async e => {
      e.preventDefault()
      const b = f.querySelector('button'); b.disabled = true
      try {
        await api('/inscription', 'POST', { prenom: f.prenom.value, courriel: f.courriel.value, consentement: f.consentement.checked, captcha: robot.jeton() })
        f.reset(); message(zone, 'C’est noté. Vous serez prévenu par e-mail.')
      } catch (err) { message(zone, err.message, true) }
      robot.refaire(); b.disabled = false
    })
  }
})
