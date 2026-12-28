import { $, api, esc, message } from './commun.js'
const video = document.querySelector('.viseur video'), verdict = $('#verdict'), zone = $('#connexion .message')
const TITRES = { valide: 'Entrée validée', deja: 'Déjà entré', annule: 'Billet annulé', faux: 'Billet inconnu', autre: 'Autre rendez-vous' }
const affluence = d => $('#affluence').textContent = `${d.entres} entrées sur ${d.billets} billets`
async function ouvrir() {
  const { role } = await api('/session')
  $('#connexion').hidden = !!role; $('#scan').hidden = !role
  if (role) {
    const d = await api('/controle')
    $('#pour').innerHTML = d.entrees.map(x => `<option value="${esc(x.id)}">${esc(x.nom)}${x.jour ? ` (${x.jour.slice(8)}/${x.jour.slice(5, 7)})` : ''}</option>`).join('')
    affluence(d)
  }
}
$('#pour').addEventListener('change', async () => affluence(await api(`/controle?pour=${encodeURIComponent($('#pour').value)}`)))
$('#connexion').addEventListener('submit', async e => {
  e.preventDefault()
  try { await api('/session', 'POST', { code: $('#code').value }); $('#code').value = ''; await ouvrir() } catch (err) { message(zone, err.message, true) }
})
let occupe = false, dernier = '', dernierA = 0
async function verifier(qr) {
  occupe = true
  try {
    const d = await api('/controle', 'POST', { qr, pour: $('#pour').value }), b = d.billet
    affluence(d)
    verdict.className = d.resultat
    verdict.innerHTML = `<b>${TITRES[d.resultat]}</b>${b ? `${esc(b.porteur)}<br>${esc(b.place)}${b.pack ? `, ${esc(b.pack)}` : ''}${b.taille ? `, taille ${esc(b.taille)}` : ''}${d.resultat === 'deja' ? `<br>à ${new Date(b.entre_le).toLocaleTimeString('fr-FR')}` : ''}` : ''}`
    navigator.vibrate?.(d.resultat === 'valide' ? 80 : [200, 100, 200])
  } catch (e) {
    verdict.className = ''; verdict.innerHTML = `<b>Non vérifié</b>${esc(e.message)}`
    dernier = '' // permet de rescanner aussitôt
    if (e.statut === 401) ouvrir()
  }
  verdict.hidden = false
  await new Promise(r => setTimeout(r, 1800))
  verdict.hidden = true; occupe = false; dernierA = Date.now()
}
const toile = document.createElement('canvas'), cx = toile.getContext('2d', { willReadFrequently: true })
function boucle() {
  if (!occupe && video.readyState >= 2 && video.videoWidth) {
    const l = Math.min(640, video.videoWidth), h = Math.round(l * video.videoHeight / video.videoWidth)
    toile.width = l; toile.height = h; cx.drawImage(video, 0, 0, l, h)
    const q = window.jsQR(cx.getImageData(0, 0, l, h).data, l, h, { inversionAttempts: 'dontInvert' })
    // Le billet resté devant la caméra ne doit pas être relu comme « déjà entré ».
    if (q?.data) { if (q.data !== dernier || Date.now() - dernierA > 4000) { dernier = q.data; verifier(q.data) } else dernierA = Date.now() }
  }
  setTimeout(boucle, 120)
}
$('#camera').addEventListener('click', async () => {
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    await video.play(); $('#camera').hidden = true; boucle()
  } catch { $('#camera').textContent = 'Caméra refusée : autorisez-la puis réessayez' }
})
$('#manuel').addEventListener('submit', async e => { e.preventDefault(); const q = $('#qr').value; if (q && !occupe) { $('#qr').value = ''; await verifier(q); $('#qr').focus() } })
ouvrir()
