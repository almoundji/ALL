import pg from 'pg'
import { getConnectionString } from '@netlify/database'
import type { Base } from './db.mts'

/** Base Netlify. Les migrations de netlify/database/migrations sont appliquées par Netlify au déploiement. */
export function ouvrirPostgres(): Base {
  const pool = new pg.Pool({ connectionString: getConnectionString(), max: 3, idleTimeoutMillis: 10_000 })
  pool.on('error', e => console.error('connexion à la base perdue', e.message))
  return {
    query: (sql, p) => pool.query(sql, p) as any,
    async tx(f) {
      const cx = await pool.connect()
      try {
        await cx.query('BEGIN')
        const r = await f({ query: (sql, p) => cx.query(sql, p) as any })
        await cx.query('COMMIT')
        return r
      } catch (e) { await cx.query('ROLLBACK').catch(() => {}); throw e } finally { cx.release() }
    },
  }
}
