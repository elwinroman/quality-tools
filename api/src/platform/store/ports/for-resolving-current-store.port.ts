import type { CurrentStore } from '@shared/domain/current-store'

/**
 * Puerto de plataforma para resolver el store activo y el usuario actual.
 * La implementación la aporta el módulo que posee la sesión (auth).
 */
export interface ForResolvingCurrentStore {
  resolve(): Promise<CurrentStore>
}
