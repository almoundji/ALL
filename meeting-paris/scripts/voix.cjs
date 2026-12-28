// Ajoute un extrait sonore authentique (voix ou musique) au teaser : coupe, niveau homogène, fondus.
// Usage : node scripts/voix.cjs discours.mp4 1:23 1:34      (fichier audio ou vidéo, début, fin ; nécessite ffmpeg)
// Pour une chanson, ajouter « musique » à la fin : départ immédiat et fondu de sortie plus long.
// Le plan final est prolongé si l'extrait dépasse la durée de l'image. Relançable à volonté.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path')
const [, , source, debut, fin, genre] = process.argv, IMAGE = 12, musique = genre === 'musique'
const DEPART = musique ? 0 : 0.6, SORTIE = musique ? 1.2 : 0.4
const s = t => String(t).split(':').reduce((a, x) => a * 60 + Number(x), 0)
const d = s(fin) - s(debut)
if (!source || !(d > 1 && d <= 30)) { console.error('Usage : node scripts/voix.cjs <fichier> <début> <fin>, extrait de 1 à 30 secondes'); process.exit(1) }
const video = path.join(__dirname, '..', 'public/video/teaser.mp4'), sortie = video + '.tmp.mp4'
const total = Math.max(IMAGE, DEPART + d + (musique ? 0 : 1))
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-ss', String(s(debut)), '-t', String(d), '-i', source, '-filter_complex',
  `[0:v]trim=0:${IMAGE},tpad=stop_mode=clone:stop_duration=${total - IMAGE}[v];[1:a]aresample=48000,loudnorm=I=-16:TP=-1.5,afade=t=in:d=0.15,afade=t=out:st=${d - SORTIE}:d=${SORTIE},adelay=${DEPART * 1000}:all=1,apad[a]`,
  '-map', '[v]', '-map', '[a]', '-t', String(total), '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-b:a', '128k', '-movflags', '+faststart', sortie], { stdio: 'inherit' })
fs.renameSync(sortie, video)
console.log(`Teaser sonorisé : ${total.toFixed(1)} s`)
