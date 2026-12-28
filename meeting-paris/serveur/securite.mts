import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Context } from 'hono'
import type { Requeteur } from './db.mts'
import type { Config } from './config.mts'

/** Erreur dont le message peut être montré au visiteur. */
export class Refus extends Error {
  statut: number
  constructor(message: string, statut = 400) { super(message); this.statut = statut }
}

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // 32 signes, sans I L O U
export const code = (n: number) => Array.from(randomBytes(n), o => ALPHABET[o & 31]).join('')

export const hmac = (secret: string, texte: string) => {
  if (!secret) throw new Error('SESSION_SECRET ou BILLET_SECRET absent')
  return createHmac('sha256', secret).update(texte).digest('base64url')
}
/** Reconnaît une clé sans la conserver ; indépendante de SESSION_SECRET, qui peut changer. */
export const empreinteCle = (cle: string) => hmac('empreinte', cle).slice(0, 16)
export function egal(a: string, b: string) {
  // Comparaison d'empreintes : durée indépendante du contenu et de la longueur.
  const e = (s: string) => createHmac('sha256', 'cmp').update(s).digest()
  return timingSafeEqual(e(a), e(b))
}

// --- Billets : « MP1.<identifiant>.<signature> » ---
export const qrBillet = (c: Config, id: string) => `MP1.${id}.${hmac(c.billetSecret, id).slice(0, 22)}`
export function lireQr(c: Config, texte: string): string | null {
  const m = /^MP1\.([0-9A-Z]{10})\.([\w-]{22})$/.exec(texte.trim())
  return m && egal(qrBillet(c, m[1]), m[0]) ? m[1] : null
}

// --- Sessions admin / contrôle ---
export type Role = 'admin' | 'controle'
const DUREE = 12 * 3600
// Signature liée au mot de passe du rôle : le changer ferme aussitôt les sessions ouvertes avec l'ancien.
const signer = (c: Config, role: string, corps: string) => hmac(`${c.sessionSecret}|${role === 'admin' ? c.adminMotDePasse : c.controleCode}`, corps)
export function creerSession(c: Config, role: Role) {
  const corps = `${role}.${Math.floor(Date.now() / 1000) + DUREE}.${code(16)}`
  return { valeur: `${corps}.${signer(c, role, corps)}`, duree: DUREE }
}
function decoder(c: Config, valeur: string | undefined) {
  if (!valeur || !c.sessionSecret) return null
  const [role, exp, id, sig] = valeur.split('.')
  if (!sig || !egal(signer(c, role, `${role}.${exp}.${id}`), sig) || Number(exp) < Date.now() / 1000) return null
  return role === 'admin' || role === 'controle' ? { role: role as Role, exp: Number(exp), cle: `sortie:${id}` } : null
}
export async function lireSession(db: Requeteur, c: Config, valeur: string | undefined): Promise<Role | null> {
  const s = decoder(c, valeur)
  if (!s || (await db.query('SELECT 1 FROM limites WHERE cle = $1', [s.cle])).rows[0]) return null
  return s.role
}
/** Déconnexion : la session est notée dans « limites » jusqu'à son terme, puis effacée par le ménage. */
export async function fermerSession(db: Requeteur, c: Config, valeur: string | undefined) {
  const s = decoder(c, valeur)
  if (s) await db.query('INSERT INTO limites VALUES ($1,$2,1) ON CONFLICT DO NOTHING', [s.cle, s.exp])
}

// --- Limitation de débit, par adresse IP (hachée, jamais stockée en clair) ---
export function adresseIp(c: Config, ctx: Context): string {
  // Sans le secret ajouté par Cloudflare, l'en-tête a pu être inventé en appelant Netlify directement.
  const parCloudflare = c.cloudflareSecret && egal(ctx.req.header('x-secret-cloudflare') || '', c.cloudflareSecret)
  return (parCloudflare && ctx.req.header('cf-connecting-ip'))
    || ctx.req.header('x-nf-client-connection-ip')
    || (ctx.env as any)?.incoming?.socket?.remoteAddress || 'inconnue'
}
export async function limiter(db: Requeteur, c: Config, ctx: Context, quoi: string, max: number, secondes: number) {
  const cle = `${quoi}:${hmac(c.sessionSecret, adresseIp(c, ctx)).slice(0, 20)}`
  const fenetre = Math.floor(Date.now() / 1000 / secondes) * secondes
  const { rows } = await db.query<{ n: number }>(
    'INSERT INTO limites VALUES ($1,$2,1) ON CONFLICT (cle, fenetre) DO UPDATE SET n = limites.n + 1 RETURNING n', [cle, fenetre])
  if (rows[0].n > max) throw new Refus('Trop de tentatives. Patientez quelques minutes puis réessayez.', 429)
  /** Retire cet essai du décompte. */
  return () => db.query('UPDATE limites SET n = n - 1 WHERE cle = $1 AND fenetre = $2', [cle, fenetre])
}

// --- Captcha Cloudflare Turnstile ---
export async function verifierCaptcha(c: Config, ctx: Context, jeton: unknown) {
  if (!c.turnstileSecret) {
    if (c.demo) return
    throw new Refus('Service momentanément indisponible.', 503)
  }
  const corps = new URLSearchParams({ secret: c.turnstileSecret, response: String(jeton || '') })
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: corps })
  const d = await r.json() as { success: boolean }
  if (!d.success) throw new Refus('La vérification anti-robot a échoué. Rechargez la page et réessayez.', 403)
}
