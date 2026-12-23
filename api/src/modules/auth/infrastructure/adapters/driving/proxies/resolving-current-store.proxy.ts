import type { ForResolvingCurrentStoreContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import { CurrentStore, ForResolvingCurrentStore } from '@auth/domain/ports/driving/for-resolving-current-store.port'

/**
 * Proxy driving hacia la resolución del store activo: traduce el contexto de
 * sesión de auth a la forma plana `{ store, userId }` que consumen los demás
 * módulos, sin exponer el detalle de la sesión.
 */
export class ResolvingCurrentStoreProxy implements ForResolvingCurrentStore {
  constructor(private readonly resolvingCurrentStoreContext: ForResolvingCurrentStoreContext) {}

  async resolve(): Promise<CurrentStore> {
    const { authContext, store } = await this.resolvingCurrentStoreContext.resolve()
    return { store, userId: authContext.userId }
  }
}
