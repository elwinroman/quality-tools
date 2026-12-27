const CACHE_KEY_VERSION = 'v1'

/**
 * Clave de caché de sql-diagnostics, aislada por servidor y base de datos del
 * store activo. Las partes se codifican para evitar colisiones con `:`.
 */
export function buildSqlDiagnosticsCacheKey(
  scope: 'object-queries' | 'query-store-options',
  host: string,
  database: string,
  ...parts: Array<string | number>
): string {
  const encoded = [scope, host, database, ...parts].map(part => encodeURIComponent(String(part)))

  return `sql-diagnostics:${CACHE_KEY_VERSION}:${encoded.join(':')}`
}
