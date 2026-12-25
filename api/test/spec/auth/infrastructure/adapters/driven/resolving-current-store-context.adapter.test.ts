import { ForStoringSessionCredentials } from '@auth/domain/ports/driven/for-storing-session-credentials.port'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { authContextControl } = vi.hoisted(() => ({
  authContextControl: { get: vi.fn() },
}))

vi.mock('@auth/infrastructure/auth-context', () => ({
  getAuthContext: authContextControl.get,
}))

describe('ResolvingCurrentStoreContextAdapter', () => {
  const cachedCredentials = {
    host: 'database.local',
    database: 'quality',
    user: 'encrypted-user',
    password: 'encrypted-password',
  }
  const storingSessionCredentials: ForStoringSessionCredentials = {
    save: vi.fn(),
    find: vi.fn(),
    delete: vi.fn(),
    prepareSelectedDatabaseUpdate: vi.fn(),
    rotateRefreshToken: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    authContextControl.get.mockReturnValue({ userId: 17, sessionId: 'session-42' })
    vi.mocked(storingSessionCredentials.find).mockResolvedValue({
      credentials: {
        ...cachedCredentials,
        user: 'decrypted:encrypted-user',
        password: 'decrypted:encrypted-password',
      },
      origin: CredentialOrigin.User,
    })
  })

  it('resuelve el mismo contexto de store con credenciales cacheadas desencriptadas', async () => {
    const resolver = new ResolvingCurrentStoreContextAdapter(storingSessionCredentials)

    await expect(resolver.resolve()).resolves.toEqual({
      authContext: { userId: 17, sessionId: 'session-42' },
      store: {
        credentials: {
          host: 'database.local',
          database: 'quality',
          user: 'decrypted:encrypted-user',
          password: 'decrypted:encrypted-password',
        },
        origin: CredentialOrigin.User,
      },
    })
    expect(storingSessionCredentials.find).toHaveBeenCalledWith(17, 'session-42')
  })

  it('preserva el error cuando no existe contexto de autenticación', async () => {
    authContextControl.get.mockReturnValue(undefined)
    const resolver = new ResolvingCurrentStoreContextAdapter(storingSessionCredentials)

    await expect(resolver.resolve()).rejects.toThrow('No se pudo recuperar el contexto de autenticación')
    expect(storingSessionCredentials.find).not.toHaveBeenCalled()
  })

  it('preserva el error cuando no existen credenciales cacheadas', async () => {
    vi.mocked(storingSessionCredentials.find).mockResolvedValue(null)
    const resolver = new ResolvingCurrentStoreContextAdapter(storingSessionCredentials)

    await expect(resolver.resolve()).rejects.toBeInstanceOf(CacheCredentialNotFoundException)
  })
})
