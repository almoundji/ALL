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
export function creerSession(c: Config, role: Role) {
  const corps = `${role}.${Math.floor(Date.now() / 1000) + DUREE}`
  return { valeur: `${corps}.${hmac(c.sessionSecret, corps)}`, duree: DUREE }
}
export function lireSession(c: Config, valeur: string | undefined): Role | null {
  if (!valeur || !c.sessionSecret) return null
  const [role, exp, sig] = valeur.split('.')
  if (!sig || !egal(hmac(c.sessionSecret, `${role}.${exp}`), sig) || Number(exp) < Date.now() / 1000) return null
  return role === 'admin' || role === 'controle' ? role : null
}

// --- Limitation de débit, par adresse IP (hachée, jamais stockée en clair) ---
export function adresseIp(c: Config, ctx: Context): string {
  return (c.derriereCloudflare && ctx.req.header('cf-connecting-ip'))
    || ctx.req.header('x-nf-client-connection-ip')
    || (ctx.env as any)?.incoming?.socket?.remoteAddress || 'inconnue'
}
export async function limiter(db: Requeteur, c: Config, ctx: Context, quoi: string, max: number, secondes: number) {
  const cle = `${quoi}:${hmac(c.sessionSecret, adresseIp(c, ctx)).slice(0, 20)}`
  const fenetre = Math.floor(Date.now() / 1000 / secondes) * secondes
  const { rows } = await db.query<{ n: number }>(
    'INSERT INTO limites VALUES ($1,$2,1) ON CONFLICT (cle, fenetre) DO UPDATE SET n = limites.n + 1 RETURNING n', [cle, fenetre])
  if (rows[0].n > max) throw new Refus('Trop de tentatives. Patientez quelques minutes puis réessayez.', 429)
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
