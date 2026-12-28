import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ContextResolvingCurrentStoreAdapter } from '@platform/store/context-resolving-current-store.adapter'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { requestContextControl } = vi.hoisted(() => ({
  requestContextControl: { get: vi.fn() },
}))

vi.mock('@platform/context', () => ({
  getRequestContext: requestContextControl.get,
}))

const store = {
  credentials: { host: 'database.local', database: 'quality', user: 'user', password: 'pass' },
  origin: CredentialOrigin.User,
}

describe('ContextResolvingCurrentStoreAdapter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('debería devolver store y userId desde el contexto de request', async () => {
    requestContextControl.get.mockReturnValue({ identity: { userId: 17, sessionId: 'session-42' }, store })
    const resolver = new ContextResolvingCurrentStoreAdapter()

    await expect(resolver.resolve()).resolves.toEqual({ store, userId: 17, sessionId: 'session-42' })
  })

  it('debería lanzar error cuando no hay identidad en el contexto', async () => {
    requestContextControl.get.mockReturnValue(undefined)
    const resolver = new ContextResolvingCurrentStoreAdapter()

    await expect(resolver.resolve()).rejects.toThrow('No se pudo recuperar el contexto de autenticación')
  })

  it('debería lanzar CacheCredentialNotFoundException cuando no hay store', async () => {
    requestContextControl.get.mockReturnValue({ identity: { userId: 17, sessionId: 'session-42' } })
    const resolver = new ContextResolvingCurrentStoreAdapter()

    await expect(resolver.resolve()).rejects.toBeInstanceOf(CacheCredentialNotFoundException)
  })
})
