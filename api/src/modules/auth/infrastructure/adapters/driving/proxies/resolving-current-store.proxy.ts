import type { ForResolvingCurrentStoreContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import { traceOperation } from '@platform/observability/trace-operation'
import { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import { CurrentStore } from '@shared/domain/current-store'

/**
 * Proxy driving hacia la resolución del store activo: traduce el contexto de
 * sesión de auth a la forma plana `{ store, userId }` que consumen los demás
 * módulos, sin exponer el detalle de la sesión.
 */
@traceOperation()
export class ResolvingCurrentStoreProxy implements ForResolvingCurrentStore {
  constructor(private readonly resolvingCurrentStoreContext: ForResolvingCurrentStoreContext) {}

  async resolve(): Promise<CurrentStore> {
    const { authContext, store } = await this.resolvingCurrentStoreContext.resolve()
    return { store, userId: authContext.userId }
  }
}
