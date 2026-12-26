export interface Config {
  demo: boolean
  urlSite: string
  sessionSecret: string
  billetSecret: string
  adminMotDePasse: string
  controleCode: string
  stripeCle: string
  stripeWebhook: string
  turnstileSite: string
  turnstileSecret: string
  resendCle: string
  expediteur: string
  derriereCloudflare: boolean
}

export function lireConfig(env: Record<string, string | undefined>): Config {
  const demo = env.MODE_DEMO === '1'
  const v = (cle: string) => env[cle] || ''
  return {
    demo,
    urlSite: (env.URL_SITE || env.URL || 'http://localhost:8888').replace(/\/$/, ''),
    sessionSecret: v('SESSION_SECRET'),
    billetSecret: v('BILLET_SECRET'),
    adminMotDePasse: v('ADMIN_MOT_DE_PASSE'),
    controleCode: v('CONTROLE_CODE'),
    stripeCle: demo ? '' : v('STRIPE_SECRET_KEY'),
    stripeWebhook: v('STRIPE_WEBHOOK_SECRET'),
    turnstileSite: v('TURNSTILE_SITE_KEY'),
    turnstileSecret: v('TURNSTILE_SECRET_KEY'),
    resendCle: v('RESEND_API_KEY'),
    expediteur: v('COURRIEL_EXPEDITEUR'),
    derriereCloudflare: env.DERRIERE_CLOUDFLARE === '1',
  }
}

/** Réglages manquants : tant qu'il en reste, la vente est refusée (hors démo). */
export function manquants(c: Config): string[] {
  const requis: [string, string][] = [
    ['SESSION_SECRET', c.sessionSecret], ['BILLET_SECRET', c.billetSecret],
    ...(c.demo ? [] : [
    ['STRIPE_SECRET_KEY', c.stripeCle], ['STRIPE_WEBHOOK_SECRET', c.stripeWebhook],
    ['TURNSTILE_SITE_KEY', c.turnstileSite], ['TURNSTILE_SECRET_KEY', c.turnstileSecret],
    ['RESEND_API_KEY', c.resendCle], ['COURRIEL_EXPEDITEUR', c.expediteur],
    ] as [string, string][]),
  ]
  return requis.filter(([, v]) => !v).map(([k]) => k)
}
