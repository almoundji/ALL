import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import type { Base } from './db.mts'

const MIGRATIONS = new URL('../netlify/database/migrations/', import.meta.url)

/** PostgreSQL embarqué, ventes ouvertes : pour le développement et les tests uniquement. */
export async function ouvrirPglite(dossier?: string): Promise<Base> {
  const pg = await PGlite.create(dossier)
  const { rows } = await pg.query(`SELECT 1 FROM information_schema.tables WHERE table_name = 'commandes'`)
  if (!rows.length) {
    for (const f of readdirSync(MIGRATIONS).sort()) await pg.exec(readFileSync(new URL(f, MIGRATIONS), 'utf8'))
    await pg.exec(`UPDATE reglages SET valeur = '"ouverte"' WHERE cle = 'phase'`)
  }
  return { query: (s, p) => pg.query(s, p) as any, tx: f => pg.transaction(t => f({ query: (s, p) => t.query(s, p) as any })) as any }
}
