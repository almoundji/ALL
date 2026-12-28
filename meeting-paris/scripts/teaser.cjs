// DATE_TEASER="Samedi…" remplace la ligne de date du plan final.
// Fabrique le teaser provisoire (12 s) et la boucle d'arrière-plan. Nécessite Playwright et ffmpeg.
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os')
const R = path.join(__dirname, '..', 'public'), IPS = 25, DUREE = 12
const url = (f, t) => `data:${t};base64,${fs.readFileSync(path.join(R, f)).toString('base64')}`
const html = `<style>@font-face{font-family:M;src:url(${url('polices/manrope-latin.woff2', 'font/woff2')});font-weight:200 800}
*{margin:0}body{width:1280px;height:720px;overflow:hidden;background:#00401a;font-family:M;color:#fff;position:relative}
img.p{position:absolute;left:0;top:0;width:1280px;transform-origin:51% 21%}#v{position:absolute;inset:0;background:#00280f}
.t{position:absolute;left:80px;bottom:80px;font-weight:800;font-size:92px;line-height:1;letter-spacing:-.035em;white-space:pre-line}
#f{position:absolute;inset:0;background:#006725;clip-path:inset(0 100% 0 0)}#r{position:absolute;inset:0;left:auto;width:50%;background:#9f1a16;clip-path:inset(100% 0 0 0)}
#fin{position:absolute;left:80px;top:205px}#fin h1{font-size:82px;line-height:1;letter-spacing:-.035em;font-weight:800;width:560px}#fin p{font-size:30px;font-weight:600;margin-top:26px}#fin p.n{margin:0 0 20px}
#logo{position:absolute;right:90px;top:285px;width:400px}</style>
<img class="p" src="${url('images/sonko-meeting.jpg', 'image/jpeg')}"><div id="v"></div><div class="t"></div><div id="f"></div><div id="r"></div><div id="fin"><p class="n">Tera Meeting Pastef France</p><h1>Ousmane Sonko à Paris</h1><p>${process.env.DATE_TEASER || 'Date et salle bientôt annoncées'}</p></div><img id="logo" src="${url('images/logo-blanc.png', 'image/png')}">
<script>const q=s=>document.querySelector(s),b=(x,a,z)=>Math.min(1,Math.max(0,(x-a)/(z-a))),e=x=>1-(1-x)**3
const L=[[.6,3.2,'La diaspora\\nse rassemble'],[3.6,6.2,'Une voix'],[6.5,8.4,'Un rendez-vous']]
window.img=(t,fond)=>{const P=q('.p')
if(fond){const k=.5-.5*Math.cos(t/12*2*Math.PI);P.style.transform='scale('+(1.02+.07*k)+')';for(const s of ['#v','.t','#f','#r','#fin','#logo'])q(s).style.display='none';return}
const c=t<3.4?[1.05+t*.025,0,-60]:t<6.4?[1.75-(t-3.4)*.05,0,40]:[1.25-(t-6.4)*.06,0,-20];P.style.transform='translate('+c[1]+'px,'+c[2]+'px) scale('+c[0]+')'
q('#v').style.opacity=.28+.72*(1-b(t,0,.7))
const l=L.find(l=>t>=l[0]&&t<l[1]),T=q('.t');T.textContent=l?l[2]:'';if(l){T.style.opacity=b(t,l[0],l[0]+.3)*(1-b(t,l[1]-.25,l[1]));T.style.transform='translateY('+30*(1-e(b(t,l[0],l[0]+.6)))+'px)'}
q('#f').style.clipPath='inset(0 '+100*(1-e(b(t,8.4,9.1)))+'% 0 0)';q('#r').style.clipPath='inset('+100*(1-e(b(t,8.8,9.5)))+'% 0 0 0)'
q('#fin').style.opacity=b(t,9.2,9.7);q('#logo').style.opacity=b(t,9.6,10.1)}</script>`
;(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  await p.setContent(html); await p.evaluate(() => document.fonts.ready)
  fs.mkdirSync(path.join(R, 'video'), { recursive: true })
  for (const [nom, fond, crf] of [['teaser', false, 25], ['fond', true, 31]]) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'teaser-'))
    for (let i = 0; i < IPS * DUREE; i++) { await p.evaluate(([t, f]) => img(t, f), [i / IPS, fond]); await p.screenshot({ path: `${d}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 }) }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(IPS), '-i', `${d}/%04d.jpg`, '-c:v', 'libx264', '-crf', String(crf), '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(R, 'video', nom + '.mp4')])
    fs.rmSync(d, { recursive: true })
  }
  await b.close()
})()
