import { creerApp } from '../../serveur/app.mts'
import { lireConfig } from '../../serveur/config.mts'
import { ouvrirPostgres } from '../../serveur/postgres.mts'

let app: ReturnType<typeof creerApp> | undefined
export default async (req: Request) => (app ??= creerApp(ouvrirPostgres(), lireConfig(process.env))).fetch(req)
export const config = { path: '/api/*' }
