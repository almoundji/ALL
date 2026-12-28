import { menage } from '../../serveur/app.mts'
import { lireConfig } from '../../serveur/config.mts'
import { ouvrirPostgres } from '../../serveur/postgres.mts'

export default () => menage(ouvrirPostgres(), lireConfig(process.env))
export const config = { schedule: '*/15 * * * *' }
