import { getRequestContext } from '@platform/context'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { traceOperation } from '@platform/observability/trace-operation'
import type { CurrentStore } from '@shared/domain/current-store'

import type { ForResolvingCurrentStore } from './ports/for-resolving-current-store.port'

/**
 * Resuelve el store activo directamente desde el contexto de request
 * (AsyncLocalStorage), que auth puebla al autenticar. No depende de auth.
 */
@traceOperation()
export class ContextResolvingCurrentStoreAdapter implements ForResolvingCurrentStore {
  async resolve(): Promise<CurrentStore> {
    const context = getRequestContext()
    const identity = context?.identity
    if (!identity) throw new Error('No se pudo recuperar el contexto de autenticación')

    const store = context?.store
    if (!store) throw new CacheCredentialNotFoundException(identity.userId)

    return { store, userId: identity.userId, sessionId: identity.sessionId }
  }
}
