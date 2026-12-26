import { $ } from './commun.js'
const d = $('#teaser'), v = d.querySelector('video'), fond = $('#fond')
$('#voir-teaser').addEventListener('click', () => { v.src ||= '/video/teaser.mp4'; d.showModal(); v.play().catch(() => {}) })
d.querySelector('.fermer').addEventListener('click', () => d.close())
d.addEventListener('click', e => { if (e.target === d) d.close() })
d.addEventListener('close', () => v.pause())
// Vidéo d'arrière-plan : ordinateur seulement, jamais en économie de données ni en mouvement réduit.
if (matchMedia('(min-width:900px) and (prefers-reduced-motion:no-preference)').matches && !navigator.connection?.saveData) {
  fond.src = '/video/fond.mp4'
  fond.addEventListener('playing', () => fond.classList.add('joue'))
  fond.play().catch(() => {})
}
