import type { StoreCredentials } from './store'

/**
 * Store activo de la operación autenticada y la identidad del usuario que la
 * ejecuta. Forma transversal compartida por los módulos que consultan la base
 * de datos; no depende del dominio de auth.
 */
export interface CurrentStore {
  store: StoreCredentials
  userId: number
  /** Sesión autenticada que originó la operación (cuando está disponible). */
  sessionId?: string
}
