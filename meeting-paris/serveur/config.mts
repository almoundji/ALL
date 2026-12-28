export interface Config {
  demo: boolean
  urlSite: string
  sessionSecret: string
  billetSecret: string
  adminMotDePasse: string
  controleCode: string
  stripeCle: string
  /** Clé Stripe de test : aucune somme réelle n'est débitée. */
  stripeTest: boolean
  /** Pourquoi la clé fournie n'est pas utilisable, sans jamais la révéler. */
  stripeRefus: '' | 'absente' | 'publique' | 'reelle' | 'format'
  stripeWebhook: string
  turnstileSite: string
  turnstileSecret: string
  resendCle: string
  expediteur: string
  /** Valeur que Cloudflare ajoute à chaque requête (en-tête x-secret-cloudflare). */
  cloudflareSecret: string
}

export function lireConfig(env: Record<string, string | undefined>): Config {
  const demo = env.MODE_DEMO === '1'
  const cle = (env.STRIPE_SECRET_KEY || '').trim(), test = /^(sk|rk)_test_/.test(cle)
  const v = (cle: string) => env[cle] || ''
  return {
    demo,
    urlSite: (env.URL_SITE || env.URL || 'http://localhost:8888').replace(/\/$/, ''),
    sessionSecret: v('SESSION_SECRET'),
    billetSecret: v('BILLET_SECRET'),
    adminMotDePasse: v('ADMIN_MOT_DE_PASSE'),
    controleCode: v('CONTROLE_CODE'),
    // En démonstration, une clé de production est ignorée : personne ne doit pouvoir y être débité.
    stripeCle: demo && !test ? '' : cle,
    stripeTest: test,
    stripeRefus: !cle ? 'absente' : cle.startsWith('pk_') ? 'publique' : !/^(sk|rk)_(test|live)_/.test(cle) ? 'format' : demo && !test ? 'reelle' : '',
    stripeWebhook: v('STRIPE_WEBHOOK_SECRET'),
    turnstileSite: v('TURNSTILE_SITE_KEY'),
    turnstileSecret: v('TURNSTILE_SECRET_KEY'),
    resendCle: v('RESEND_API_KEY'),
    expediteur: v('COURRIEL_EXPEDITEUR'),
    cloudflareSecret: v('CLOUDFLARE_SECRET'),
  }
}

/** Réglages manquants : tant qu'il en reste, la vente est refusée (hors démo). */
export function manquants(c: Config): string[] {
  const requis: [string, string][] = [
    ['SESSION_SECRET', c.sessionSecret], ['BILLET_SECRET', c.billetSecret],
    ...(c.demo ? [] : [
    ['STRIPE_SECRET_KEY', c.stripeCle], ['STRIPE_SECRET_KEY de production (la clé actuelle est une clé de test)', c.stripeCle && c.stripeTest ? '' : 'ok'],
    ['TURNSTILE_SITE_KEY', c.turnstileSite], ['TURNSTILE_SECRET_KEY', c.turnstileSecret],
    ['RESEND_API_KEY', c.resendCle], ['COURRIEL_EXPEDITEUR', c.expediteur],
    ] as [string, string][]),
  ]
  return requis.filter(([, v]) => !v).map(([k]) => k)
}
