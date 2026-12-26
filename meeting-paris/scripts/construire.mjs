// Assemble pages/*.html avec le gabarit commun et copie la police et le lecteur de QR dans public/.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
const racine = new URL('..', import.meta.url).pathname
const gabarit = readFileSync(racine + 'pages/_gabarit.html', 'utf8')
for (const f of readdirSync(racine + 'pages').filter(f => f.endsWith('.html') && !f.startsWith('_'))) {
  const [, entete, corps] = /^<!--([\s\S]*?)-->\n([\s\S]*)$/.exec(readFileSync(racine + 'pages/' + f, 'utf8'))
  const m = Object.fromEntries(entete.trim().split('\n').map(l => l.split(/:\s*(.*)/s).slice(0, 2)))
  const nom = f.replace('.html', '')
  const vals = {
    titre: m.titre, description: m.description || m.titre, classe: m.classe || '', contenu: corps,
    // Indexation bloquée tant que le site n'est pas officiellement lancé (INDEXATION=1 pour l'ouvrir).
    robots: process.env.INDEXATION === '1' && !m.prive ? 'index, follow' : 'noindex, nofollow',
    script: m.script ? `<script type="module" src="/js/${m.script}"></script>` : '',
  }
  let html = gabarit.replace(/\{\{(\w+)\}\}/g, (_, k) => vals[k])
  html = html.replace(`href="/${nom === 'index' ? '' : nom}" data-nav`, '$& aria-current="page"')
  writeFileSync(`${racine}public/${f}`, html)
}
mkdirSync(racine + 'public/polices', { recursive: true })
for (const v of ['latin', 'latin-ext'])
  copyFileSync(`${racine}node_modules/@fontsource-variable/manrope/files/manrope-${v}-wght-normal.woff2`, `${racine}public/polices/manrope-${v}.woff2`)
copyFileSync(racine + 'node_modules/jsqr/dist/jsQR.js', racine + 'public/js/jsQR.js')
