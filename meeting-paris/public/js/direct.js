import { $, catalogue, esc, instantParis, panne } from './commun.js'
/** Lecteur intégré pour YouTube et Facebook ; tout autre lien s'ouvre dans un nouvel onglet. */
function lecteur(lien) {
  const u = URL.parse(lien), h = u?.hostname.replace(/^(www|m)\./, '')
  const yt = h === 'youtu.be' ? u.pathname.slice(1) : h === 'youtube.com' ? u.searchParams.get('v') || /^\/(?:live|embed)\/([\w-]+)/.exec(u.pathname)?.[1] : null
  if (yt && /^[\w-]{6,20}$/.test(yt)) return { nom: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0` }
  if (h === 'facebook.com' && /\/videos\/|\/watch/.test(u.pathname)) return { nom: 'Facebook', src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(lien)}&autoplay=true&show_text=false` }
  return null
}
panne(async () => {
  const { evenement: e } = await catalogue(), z = $('#live')
  const debut = e.date?.includes('T') ? instantParis(e.date) : null
  const h = fuseau => new Date(debut).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', ...fuseau }).replace(':', ' h ').replace(' h 00', ' h')
  const ici = debut && h({}) !== h({ timeZone: 'Europe/Paris' }) ? ` Soit ${h({})} à l’heure de votre appareil.` : ''
  const avant = !debut || Date.now() < debut
  const annonce = `<p>${avant ? `Le live commencera ${debut ? `le ${new Date(debut).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' })} à ${h({ timeZone: 'Europe/Paris' })}, heure de Paris.${ici}` : 'à une date bientôt annoncée.'}` : 'Le meeting a commencé.'}</p>`
  if (!e.live) { z.innerHTML = `<h2>${avant ? 'Rendez-vous ici le jour du meeting' : 'Le live n’est pas disponible'}</h2>${annonce}<p>${avant ? 'La vidéo s’affichera sur cette page.' : 'Rechargez cette page dans quelques minutes.'}</p>`; return }
  const l = lecteur(e.live)
  z.innerHTML = `<h2>${avant ? 'Le live est prêt' : 'En direct de Paris'}</h2>${annonce}` + (l
    ? `<div class="ecran"><button type="button" class="bouton rouge">Lancer la vidéo</button><small>La vidéo est diffusée par ${l.nom}, qui peut déposer des cookies.</small></div><p><a href="${esc(e.live)}" target="_blank" rel="noopener">Ouvrir dans ${l.nom}</a></p>`
    : `<p><a class="bouton rouge" href="${esc(e.live)}" target="_blank" rel="noopener">Ouvrir le live</a></p>`)
  z.querySelector('.ecran button')?.addEventListener('click', () => {
    const f = Object.assign(document.createElement('iframe'), { src: l.src, title: 'Live du Tera Meeting Pastef France', allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowFullscreen: true })
    z.querySelector('.ecran').replaceChildren(f); f.focus()
  })
})
