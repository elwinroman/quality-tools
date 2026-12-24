import { ForResolvingCurrentStoreContext, StoreAuthContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import { ForStoringSessionCredentials } from '@auth/domain/ports/driven/for-storing-session-credentials.port'
import { getAuthContext } from '@auth/infrastructure/auth-context'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { traceOperation } from '@platform/observability/trace-operation'

@traceOperation()
export class ResolvingCurrentStoreContextAdapter implements ForResolvingCurrentStoreContext {
  constructor(private readonly storingSessionCredentials: ForStoringSessionCredentials) {}

  async resolve(): Promise<StoreAuthContext> {
    const authContext = getAuthContext()
    if (!authContext) throw new Error('No se pudo recuperar el contexto de autenticación')
    if (!authContext.sessionId) throw new CacheCredentialNotFoundException(authContext.userId)

    const cached = await this.storingSessionCredentials.find(authContext.userId, authContext.sessionId)
    if (!cached) throw new CacheCredentialNotFoundException(authContext.userId)

    return {
      authContext: {
        ...authContext,
        sessionId: authContext.sessionId,
      },
      store: {
        credentials: { ...cached.credentials },
        origin: cached.origin,
      },
    }
  }
}
