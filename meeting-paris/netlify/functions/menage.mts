import { menage } from '../../serveur/app.mts'
import { ouvrirPostgres } from '../../serveur/postgres.mts'

export default () => menage(ouvrirPostgres())
export const config = { schedule: '*/15 * * * *' }
