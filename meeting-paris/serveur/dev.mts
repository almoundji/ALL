// Serveur local : site + API + PostgreSQL embarqué. `npm run dev`, puis http://localhost:8888
import { mkdirSync } from 'node:fs'
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { creerApp } from './app.mts'
import { lireConfig } from './config.mts'
import { ouvrirPglite } from './pglite.mts'

const env: Record<string, string | undefined> = {
  MODE_DEMO: '1', // paiement simulé, ou page Stripe de test si STRIPE_SECRET_KEY=sk_test_…
  SESSION_SECRET: 'local', BILLET_SECRET: 'local', ADMIN_MOT_DE_PASSE: 'demo-admin', CONTROLE_CODE: 'demo-entree', ...process.env,
}
const port = Number(env.PORT || 8888)
mkdirSync('.donnees', { recursive: true })
const db = await ouvrirPglite('.donnees/base')
const app = new Hono()
app.route('/', creerApp(db, lireConfig({ URL_SITE: `http://localhost:${port}`, ...env })))
app.use('*', serveStatic({ root: './public', rewriteRequestPath: p => p === '/' || /\.\w+$/.test(p) ? p : `${p}.html` }))
serve({ fetch: app.fetch, port }, () => console.log(`http://localhost:${port}  (démo : admin « demo-admin », entrée « demo-entree »)`))
