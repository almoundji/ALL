export const $ = s => document.querySelector(s)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const euros = n => (n / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 100 ? 2 : 0 })

export async function api(chemin, methode = 'GET', corps, entetes = {}) {
  let r
  try {
    r = await fetch('/api' + chemin, { method: methode, headers: { ...(corps && { 'content-type': 'application/json' }), ...entetes }, body: corps && JSON.stringify(corps) })
  } catch { throw new Error('Connexion impossible. Vérifiez votre réseau puis réessayez.') }
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(d.erreur || 'Une erreur est survenue. Réessayez.'), { statut: r.status })
  return d
}

let promesse
export const catalogue = () => promesse ??= api('/catalogue').then(c => {
  $('#bandeau-demo').hidden = !c.demo
  if (c.stripeTest) $('#bandeau-demo').textContent = 'Démonstration : paiements de test, aucune somme débitée. Prix et quantités provisoires.'
  const quand = $('#quand')
  if (quand) quand.textContent = dateLieu(c.evenement)
  return c
})
/** L'heure saisie dans l'administration est celle de Paris : affichée telle quelle, quel que soit le fuseau du visiteur. */
export function dateLieu(e) {
  if (!e.date) return e.lieu ? `${e.lieu}, date bientôt annoncée` : 'Date et salle bientôt annoncées'
  const [jour, heure] = e.date.split('T')
  const d = new Date(jour + 'T00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return d[0].toUpperCase() + d.slice(1) + (heure ? ` à ${heure.replace(':', ' h ').replace(' h 00', ' h')} (heure de Paris)` : '')
    + (e.lieu ? `, ${e.lieu}${heure ? '' : ', heure bientôt annoncée'}` : heure ? ', salle bientôt annoncée' : ', heure et salle bientôt annoncées')
}

/** Instant réel d'une date saisie à l'heure de Paris (« AAAA-MM-JJTHH:MM »). */
export function instantParis(s) {
  const u = Date.parse(s + ':00Z')
  return 2 * u - Date.parse(new Date(u).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T') + 'Z')
}

/** Jour, horaires et lieu d'un rendez-vous du programme. */
export const quandRencontre = r => {
  const h = x => x.replace(':', ' h ').replace(' h 00', ' h')
  return dateLieu({ date: r.jour, lieu: 'x' }).split(',')[0] + (r.debut ? `, ${r.fin ? `de ${h(r.debut)} à ${h(r.fin)}` : `à ${h(r.debut)}`}` : ', horaire à confirmer') + `, ${r.lieu || 'lieu communiqué prochainement'}`
}

// --- Panier (dans le navigateur ; les prix sont recalculés par le serveur) ---
export const lirePanier = () => { try { const p = JSON.parse(localStorage.getItem('panier')); return Array.isArray(p) ? p : [] } catch { return [] } }
export function ecrirePanier(p) { localStorage.setItem('panier', JSON.stringify(p)); compter() }
const cle = l => [l.genre, l.place, l.pack, l.produit, l.taille].join('|')
export function ajouter(ligne, max) {
  const p = lirePanier(), deja = p.find(l => cle(l) === cle(ligne))
  const total = p.filter(l => ligne.genre === 'place' ? l.genre === 'place' : l === deja).reduce((s, l) => s + l.quantite, 0)
  if (total + ligne.quantite > max) throw new Error(ligne.genre === 'place' ? `${max} billets au maximum par commande.` : `${max} exemplaires au maximum par article.`)
  if (deja) deja.quantite += ligne.quantite; else p.push(ligne)
  ecrirePanier(p)
}
function compter() {
  const n = lirePanier().reduce((s, l) => s + l.quantite, 0)
  $('#compte').textContent = n; $('#compte').hidden = !n
}
compter()
addEventListener('storage', compter)

export function message(zone, texte, erreur = false) { zone.textContent = texte; zone.classList.toggle('erreur', erreur) }
/** Lance le chargement d'une page ; en cas de panne, l'explique et propose de réessayer. */
export async function panne(charger) {
  $('#panne')?.remove()
  try { await charger() } catch (e) {
    const n = document.createElement('div'); n.id = 'panne'; n.className = 'note'; n.setAttribute('role', 'alert')
    n.innerHTML = `<p>${esc(e.message)}</p><p><button type="button" class="bouton vert">Réessayer</button></p>`
    n.querySelector('button').addEventListener('click', () => { promesse = null; panne(charger) })
    $('main .bande .large, main .large').prepend(n)
  }
}
export const options = (n, choisi = 1) => Array.from({ length: Math.max(n, 0) }, (_, i) => `<option${i + 1 === choisi ? ' selected' : ''}>${i + 1}</option>`).join('')

/** Captcha Cloudflare Turnstile. Renvoie une fonction donnant le jeton courant. */
export async function captcha(zone, cleSite) {
  if (!cleSite) return { jeton: () => '', refaire() {} }
  await new Promise((ok, ko) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.onload = ok; s.onerror = () => ko(new Error('La vérification anti-robot n’a pas pu se charger. Rechargez la page.'))
    document.head.append(s)
  })
  const id = window.turnstile.render(zone, { sitekey: cleSite, language: 'fr' })
  return { jeton: () => window.turnstile.getResponse(id), refaire: () => window.turnstile.reset(id) }
}
catalogue().catch(() => {})
