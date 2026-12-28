import { creerApp } from '../serveur/app.mts'
import { lireConfig } from '../serveur/config.mts'
import { ouvrirPglite } from '../serveur/pglite.mts'

export const ENV = { MODE_DEMO: '1', SESSION_SECRET: 's', BILLET_SECRET: 'b', ADMIN_MOT_DE_PASSE: 'demo-admin', CONTROLE_CODE: 'demo-entree' }

export async function banc(env: Record<string, string> = {}) {
  const db = await ouvrirPglite()
  const app = creerApp(db, lireConfig({ ...ENV, ...env }))
  let ip = 0
  const appel = async (chemin: string, methode = 'GET', corps?: unknown, entetes: Record<string, string> = {}) => {
    const r = await app.request('/api' + chemin, {
      method: methode, body: corps === undefined ? undefined : typeof corps === 'string' ? corps : JSON.stringify(corps),
      headers: { 'x-nf-client-connection-ip': `10.0.0.${ip++}`, ...entetes },
    })
    const texte = await r.text()
    let d: any = texte
    try { d = JSON.parse(texte) } catch {}
    return { statut: r.status, d, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' }
  }
  return { db, appel }
}
export const place = (plus = {}) => ({ genre: 'place', place: 'normal', pack: 'pack-simple', quantite: 1, porteurs: ['Awa Test'], ...plus })
let client = 0
export const panier = (lignes: unknown[], plus = {}) => ({
  lignes, cgv: true, consentement: true, livraison: 'sur_place',
  contact: { prenom: 'Awa', nom: 'Test', courriel: `awa${client++}@example.org` }, ...plus,
})
export const suivi = (url: string) => { const [id, jeton] = url.split('#')[1].split('.'); return { id, auth: { authorization: `Bearer ${jeton}` } } }
export const stock = async (db: any, sku: string) => (await db.query('SELECT capacite, reserve, vendu FROM stocks WHERE sku = $1', [sku])).rows[0]
