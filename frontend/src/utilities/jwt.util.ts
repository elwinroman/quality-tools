/** Milisegundos desde epoch en que expira el JWT según su claim `exp`; `null` si no se puede leer. */
export function getJwtExpirationMs(token: string): number | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null

    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    const decoded = JSON.parse(atob(padded)) as { exp?: unknown }

    return typeof decoded.exp === 'number' && Number.isFinite(decoded.exp) ? decoded.exp * 1000 : null
  } catch {
    return null
  }
}

/**
 * Indica si el JWT ya expiró o expira dentro del margen indicado. Un token
 * ilegible o sin `exp` devuelve `false` para que el 401 del backend decida.
 */
export function isJwtExpiring(token: string, marginMs = 0, nowMs = Date.now()): boolean {
  const expirationMs = getJwtExpirationMs(token)
  if (expirationMs === null) return false

  return expirationMs - nowMs <= marginMs
}
