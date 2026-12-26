export interface Requeteur {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>
}
export interface Base extends Requeteur {
  tx<T>(f: (q: Requeteur) => Promise<T>): Promise<T>
}
