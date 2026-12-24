import { LoginUseCase } from '@auth/application/use-cases/login.use-case'
import { RefreshTokenUseCase } from '@auth/application/use-cases/refresh-token.use-case'
import { RegisterLoginAuditUseCase } from '@auth/application/use-cases/register-login-audit.use-case'
import { SwitchDatabaseUseCase } from '@auth/application/use-cases/switch-database.use-case'
import { ForCreatingTokens } from '@auth/domain/ports/driven/for-creating-tokens.port'
import { ForManagingUsers } from '@auth/domain/ports/driven/for-managing-users.port'
import { ForQueryingStore } from '@auth/domain/ports/driven/for-querying-store.port'
import { ForRecordingLoginAudit } from '@auth/domain/ports/driven/for-recording-login-audit.port'
import { ForRevokingTokens } from '@auth/domain/ports/driven/for-revoking-tokens.port'
import { ForStoringSessionCredentials } from '@auth/domain/ports/driven/for-storing-session-credentials.port'
import { ForVerifyingTokens } from '@auth/domain/ports/driven/for-verifying-tokens.port'
import { RefreshTokenDecoded } from '@auth/domain/schemas/token'
import { User } from '@auth/domain/schemas/user'
import { UserHashId } from '@auth/domain/value-objects/user-hash-id'
import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { KeyValueStore } from '@platform/cache/key-value-store.port'
import type { CredentialCipher } from '@platform/crypto'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException } from '@platform/exceptions/http'
import { Logger } from '@platform/logging/logger.port'
import { LoggerContext } from '@platform/logging/logger-context.port'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { StoreUserSchema } from '@shared/domain/store'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/config/enviroment', () => {
  throw new Error('Auth application use cases must not import environment configuration')
})

const credentials: StoreUserSchema = {
  host: 'database.local',
  database: 'requested',
  user: 'analyst',
  password: 'secret',
}

const details = {
  name: 'resolved',
  compatibility: 160,
  description: null,
  server: 'database.local',
  prodDatabase: 'production',
}

const logger: Logger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  fatal: vi.fn(),
}

const loggerContext: LoggerContext = { set: vi.fn() }

function createSessionStore(overrides: Partial<ForStoringSessionCredentials> = {}): ForStoringSessionCredentials {
  return {
    save: vi.fn(async () => undefined),
    find: vi.fn(async () => null),
    prepareSelectedDatabaseUpdate: vi.fn(async () => ({ commit: vi.fn(async () => ({ committed: true })) })),
    ...overrides,
  }
}

function createStoreRepository(): ForQueryingStore {
  return {
    getDetails: vi.fn(async () => details),
    getPermission: vi.fn(async () => ({ viewdefinitionPermission: true })),
    getDatabases: vi.fn(async () => []),
  }
}

function createTokenManager(refreshDecoded?: RefreshTokenDecoded): ForCreatingTokens & ForVerifyingTokens {
  return {
    createAccessToken: vi.fn(() => 'access-token'),
    createRefreshToken: vi.fn(() => 'refresh-token'),
    verifyAccessToken: vi.fn(() => {
      throw new Error('not used')
    }),
    verifyRefreshToken: vi.fn(() => {
      if (!refreshDecoded) throw new Error('not used')
      return refreshDecoded
    }),
  }
}

describe('migración de casos de uso al almacén de credenciales de sesión', () => {
  it('debería guardar en login las credenciales resueltas a través del almacén semántico', async () => {
    const storingSessionCredentials = createSessionStore()
    const managingUsers: ForManagingUsers = {
      getOrCreate: vi.fn(async () =>
        User.persisted({
          id: 17,
          hashId: UserHashId.generate('analyst', 'database.local'),
          user: 'analyst',
          host: 'database.local',
          aliasHost: 'database.local',
        }),
      ),
      getById: vi.fn(async () => null),
    }
    const loginAuditPort: ForRecordingLoginAudit = { createLoginAudit: vi.fn(async () => true) }
    const registerLoginAudit = new RegisterLoginAuditUseCase(loginAuditPort, logger)
    const useCase = new LoginUseCase(
      managingUsers,
      createStoreRepository(),
      storingSessionCredentials,
      createTokenManager(),
      registerLoginAudit,
      logger,
    )
    const clientMetadata = { userAgent: 'Mozilla/5.0', ip: '10.0.0.5' }

    await useCase.execute(credentials, clientMetadata)

    expect(storingSessionCredentials.save).toHaveBeenCalledWith(
      17,
      expect.any(String),
      { ...credentials, database: 'resolved' },
      { ...clientMetadata, createdAt: expect.any(Date) },
    )
    const [, savedSessionId] = vi.mocked(storingSessionCredentials.save).mock.calls[0]
    expect(loginAuditPort.createLoginAudit).toHaveBeenCalledWith({
      idUser: 17,
      database: 'resolved',
      accessedAt: expect.any(Date),
      sessionId: savedSessionId,
      ...clientMetadata,
    })
  })

  it('debería usar en refresh los almacenes semánticos y revocar el token durante su vida restante cuando no hay credenciales', async () => {
    const decoded: RefreshTokenDecoded = {
      user_id: 17,
      username: 'analyst',
      session_id: 'session-42',
      type: 'refresh_token',
      jti: 'refresh-jti',
      expirationCountdown: 600,
    }
    const storingSessionCredentials = createSessionStore()
    const revokingTokens: ForRevokingTokens = {
      isRevoked: vi.fn(async () => false),
      revoke: vi.fn(async () => undefined),
    }
    const tokens = createTokenManager(decoded)
    const useCase = new RefreshTokenUseCase(tokens, tokens, revokingTokens, logger, loggerContext, storingSessionCredentials)

    await expect(useCase.execute('refresh-token')).rejects.toBeInstanceOf(CacheCredentialNotFoundException)

    expect(tokens.verifyRefreshToken).toHaveBeenCalledWith('refresh-token')
    expect(storingSessionCredentials.find).toHaveBeenCalledWith(17, 'session-42')
    expect(revokingTokens.revoke).toHaveBeenCalledWith({ type: 'refresh_token', jti: 'refresh-jti', userId: 17 }, 600)
  })

  it('debería crear un nuevo token de acceso en refresh tras una consulta exitosa de credenciales', async () => {
    const decoded: RefreshTokenDecoded = {
      user_id: 17,
      username: 'analyst',
      session_id: 'session-42',
      type: 'refresh_token',
      jti: 'refresh-jti',
      expirationCountdown: 600,
    }
    const storingSessionCredentials = createSessionStore({
      find: vi.fn(async () => ({ credentials, origin: CredentialOrigin.User })),
    })
    const revokingTokens: ForRevokingTokens = {
      isRevoked: vi.fn(async () => false),
      revoke: vi.fn(async () => undefined),
    }
    const tokens = createTokenManager(decoded)
    const useCase = new RefreshTokenUseCase(tokens, tokens, revokingTokens, logger, loggerContext, storingSessionCredentials)

    await expect(useCase.execute('refresh-token')).resolves.toEqual({ accessToken: 'access-token' })

    expect(storingSessionCredentials.find).toHaveBeenCalledWith(17, 'session-42')
    expect(tokens.createAccessToken).toHaveBeenCalledWith(17, 'analyst', 'session-42')
    expect(revokingTokens.revoke).not.toHaveBeenCalled()
  })

  it('debería rechazar en refresh un token revocado antes de consultar las credenciales de sesión', async () => {
    const decoded: RefreshTokenDecoded = {
      user_id: 17,
      username: 'analyst',
      session_id: 'session-42',
      type: 'refresh_token',
      jti: 'refresh-jti',
      expirationCountdown: 600,
    }
    const storingSessionCredentials = createSessionStore()
    const revokingTokens: ForRevokingTokens = {
      isRevoked: vi.fn(async () => true),
      revoke: vi.fn(async () => undefined),
    }
    const useCase = new RefreshTokenUseCase(
      createTokenManager(decoded),
      createTokenManager(decoded),
      revokingTokens,
      logger,
      loggerContext,
      storingSessionCredentials,
    )

    await expect(useCase.execute('refresh-token')).rejects.toBeInstanceOf(ForbiddenException)

    expect(revokingTokens.isRevoked).toHaveBeenCalledWith('refresh-jti')
    expect(storingSessionCredentials.find).not.toHaveBeenCalled()
    expect(revokingTokens.revoke).not.toHaveBeenCalled()
  })

  it('debería propagar en refresh el fallo de revocación en lugar de reemplazarlo por CacheCredentialNotFoundException', async () => {
    const revocationFailure = new Error('revocation failed')
    const decoded: RefreshTokenDecoded = {
      user_id: 17,
      username: 'analyst',
      session_id: 'session-42',
      type: 'refresh_token',
      jti: 'refresh-jti',
      expirationCountdown: 600,
    }
    const revokingTokens: ForRevokingTokens = {
      isRevoked: vi.fn(async () => false),
      revoke: vi.fn(async () => {
        throw revocationFailure
      }),
    }
    const useCase = new RefreshTokenUseCase(
      createTokenManager(decoded),
      createTokenManager(decoded),
      revokingTokens,
      logger,
      loggerContext,
      createSessionStore(),
    )

    await expect(useCase.execute('refresh-token')).rejects.toBe(revocationFailure)
  })

  it.each([-2, -1, 0])('debería rechazar en switch-database TTL %i antes de llamar al repositorio de store', async ttl => {
    const keyValueStore: KeyValueStore = {
      set: vi.fn(async () => undefined),
      compareAndSet: vi.fn(async () => false),
      get: vi.fn(async () => null),
      delete: vi.fn(async () => undefined),
      ttl: vi.fn(async () => ttl),
      keys: vi.fn(async () => []),
      hset: vi.fn(async () => undefined),
      hgetall: vi.fn(async () => ({})),
      ping: vi.fn(async () => 'PONG'),
    }
    const cipher: CredentialCipher = { encrypt: vi.fn(value => value), decrypt: vi.fn(value => value) }
    const storingSessionCredentials = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)
    const queryingStore = createStoreRepository()
    const useCase = new SwitchDatabaseUseCase(storingSessionCredentials, queryingStore, logger)

    await expect(useCase.execute(17, 'session-42', 'requested-target', credentials)).rejects.toBeInstanceOf(
      CacheCredentialNotFoundException,
    )

    expect(queryingStore.getDetails).not.toHaveBeenCalled()
    expect(queryingStore.getPermission).not.toHaveBeenCalled()
    expect(keyValueStore.set).not.toHaveBeenCalled()
  })

  it('debería preparar en switch-database antes de la validación y confirmar la base de datos resuelta', async () => {
    const commit = vi.fn(async () => ({ committed: true }))
    const prepare = vi.fn(async () => ({ commit }))
    const storingSessionCredentials = createSessionStore({ prepareSelectedDatabaseUpdate: prepare })
    const queryingStore = createStoreRepository()
    const useCase = new SwitchDatabaseUseCase(storingSessionCredentials, queryingStore, logger)

    const result = await useCase.execute(17, 'session-42', 'requested-target', credentials)

    expect(result).toEqual({ ...details, viewdefinitionPermission: true })
    expect(prepare).toHaveBeenCalledWith(17, 'session-42')
    expect(commit).toHaveBeenCalledWith({
      ...credentials,
      database: 'resolved',
    })
    expect(prepare.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(queryingStore.getDetails).mock.invocationCallOrder[0])
    expect(vi.mocked(queryingStore.getPermission).mock.invocationCallOrder[0]).toBeLessThan(commit.mock.invocationCallOrder[0])
  })
})
