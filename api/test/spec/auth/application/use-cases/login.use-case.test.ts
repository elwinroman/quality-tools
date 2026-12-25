import { LoginUseCase } from '@auth/application/use-cases/login.use-case'
import { RegisterLoginAuditUseCase } from '@auth/application/use-cases/register-login-audit.use-case'
import { ForCreatingTokens } from '@auth/domain/ports/driven/for-creating-tokens.port'
import { ForManagingUsers } from '@auth/domain/ports/driven/for-managing-users.port'
import { ForQueryingStore } from '@auth/domain/ports/driven/for-querying-store.port'
import { ForRecordingLoginAudit } from '@auth/domain/ports/driven/for-recording-login-audit.port'
import { ForStoringSessionCredentials, RefreshRotationResult } from '@auth/domain/ports/driven/for-storing-session-credentials.port'
import { User } from '@auth/domain/schemas/user'
import { RefreshRotationStatus, RefreshTokenState } from '@auth/domain/value-objects/refresh-token-state'
import { UserHashId } from '@auth/domain/value-objects/user-hash-id'
import { Logger } from '@platform/logging/logger.port'
import { StoreUserSchema } from '@shared/domain/store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Guarda invertida: la capa application no debe importar la configuración de entorno.
vi.mock('@/config/enviroment', () => {
  throw new Error('LoginUseCase no debe importar @/config/enviroment')
})

const NOW = new Date('2026-01-01T00:00:00.000Z')
const NOW_SECONDS = Math.floor(NOW.getTime() / 1000)
const REFRESH_TTL_SECONDS = 2_592_000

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

function createSessionStore() {
  const save = vi.fn(async () => undefined)
  const storingSessionCredentials: ForStoringSessionCredentials = {
    save,
    find: vi.fn(async () => null),
    delete: vi.fn(async () => undefined),
    prepareSelectedDatabaseUpdate: vi.fn(async () => ({ commit: vi.fn(async () => ({ committed: true })) })),
    rotateRefreshToken: vi.fn(async (): Promise<RefreshRotationResult> => ({ status: RefreshRotationStatus.Missing })),
  }

  return { storingSessionCredentials, save }
}

function createStoreRepository(): ForQueryingStore {
  return {
    getDetails: vi.fn(async () => details),
    getPermission: vi.fn(async () => ({ viewdefinitionPermission: true })),
    getDatabases: vi.fn(async () => []),
  }
}

function createTokenManager() {
  const tokens: ForCreatingTokens = {
    createAccessToken: vi.fn(() => 'access-token'),
    createRefreshToken: vi.fn(() => 'refresh-token'),
  }

  return tokens
}

function createManagingUsers(): ForManagingUsers {
  return {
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
}

describe('LoginUseCase', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('debería guardar la sesión con el jti y la expiración absoluta del refresh inicial', async () => {
    const { storingSessionCredentials, save } = createSessionStore()
    const tokenManager = createTokenManager()
    const loginAuditPort: ForRecordingLoginAudit = { createLoginAudit: vi.fn(async () => true) }
    const useCase = new LoginUseCase(
      createManagingUsers(),
      createStoreRepository(),
      storingSessionCredentials,
      tokenManager,
      new RegisterLoginAuditUseCase(loginAuditPort, logger),
      logger,
      REFRESH_TTL_SECONDS,
    )
    const clientMetadata = { userAgent: 'Mozilla/5.0', ip: '10.0.0.5' }

    const result = await useCase.execute(credentials, clientMetadata)

    const sessionId = vi.mocked(tokenManager.createAccessToken).mock.calls[0][2]
    const refreshJti = vi.mocked(tokenManager.createRefreshToken).mock.calls[0][3]
    expect(tokenManager.createRefreshToken).toHaveBeenCalledWith(17, 'analyst', sessionId, refreshJti, REFRESH_TTL_SECONDS)
    expect(save).toHaveBeenCalledWith(
      17,
      sessionId,
      { ...credentials, database: 'resolved' },
      { ...clientMetadata, createdAt: NOW },
      RefreshTokenState.issue(refreshJti, REFRESH_TTL_SECONDS, NOW_SECONDS),
    )
    expect(loginAuditPort.createLoginAudit).toHaveBeenCalledWith({
      idUser: 17,
      database: 'resolved',
      accessedAt: NOW,
      sessionId,
      ...clientMetadata,
    })
    expect(result.token).toEqual({ accessToken: 'access-token', refreshToken: 'refresh-token' })
  })
})
