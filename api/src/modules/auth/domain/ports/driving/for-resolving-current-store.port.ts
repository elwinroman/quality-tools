import { StoreCredentials } from '@shared/domain/store'

/**
 * Store activo de la operación autenticada y la identidad del usuario que la
 * ejecuta. Las credenciales son copias en texto plano acotadas al llamador y no
 * deben retenerse más allá de la operación.
 */
export interface CurrentStore {
  store: StoreCredentials
  userId: number
}

/**
 * Puerto driving que publica la resolución del store activo y del usuario
 * actual para que otros módulos los consuman sin conocer la sesión de auth.
 */
export interface ForResolvingCurrentStore {
  resolve(): Promise<CurrentStore>
}
