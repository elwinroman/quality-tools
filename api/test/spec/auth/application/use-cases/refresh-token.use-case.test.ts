import { RefreshTokenUseCase } from '@auth/application/use-cases/refresh-token.use-case'
import { ForCreatingTokens } from '@auth/domain/ports/driven/for-creating-tokens.port'
import { ForRevokingTokens } from '@auth/domain/ports/driven/for-revoking-tokens.port'
import { ForStoringSessionCredentials, RefreshRotationResult } from '@auth/domain/ports/driven/for-storing-session-credentials.port'
import { ForVerifyingTokens } from '@auth/domain/ports/driven/for-verifying-tokens.port'
import { RefreshTokenDecoded, TokenTypeEnum } from '@auth/domain/schemas/token'
import { RefreshRotationStatus, RefreshTokenState } from '@auth/domain/value-objects/refresh-token-state'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException } from '@platform/exceptions/http'
import { Logger } from '@platform/logging/logger.port'
import { LoggerContext, LoggerContextUpdate } from '@platform/logging/logger-context.port'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Guarda invertida: el use-case (capa application) no debe importar la configuración de entorno.
vi.mock('@/config/enviroment', () => {
  throw new Error('RefreshTokenUseCase no debe importar @/config/enviroment')
})

const NOW = new Date('2026-01-01T00:00:00.000Z')
const NOW_SECONDS = Math.floor(NOW.getTime() / 1000)
const GRACE_SECONDS = 10

const DECODED: RefreshTokenDecoded = {
  user_id: 17,
  username: 'analyst',
  session_id: 'session-42',
  type: TokenTypeEnum.Refresh,
  jti: 'jti-1',
  expirationCountdown: 600,
}

function createTokenManager(decoded: RefreshTokenDecoded = DECODED) {
  const tokenManager: ForCreatingTokens & ForVerifyingTokens = {
    createAccessToken: vi.fn(() => 'access-token'),
    createRefreshToken: vi.fn((_id, _username, _sessionId, jti: string, ttl: number) => `refresh:${jti}:${ttl}`),
    verifyAccessToken: vi.fn(() => {
      throw new Error('not used')
    }),
    verifyRefreshToken: vi.fn(() => decoded),
  }

  return tokenManager
}

function createFakeRevocationStore(overrides: Partial<ForRevokingTokens> = {}) {
  const revoke = vi.fn(async () => undefined)
  const revokingTokens: ForRevokingTokens = {
    isRevoked: vi.fn(async () => false),
    revoke,
    ...overrides,
  }

  return { revokingTokens, revoke }
}

function createFakeSessionStore(rotation: RefreshRotationResult) {
  const rotateRefreshToken = vi.fn(async () => rotation)
  const deleteSession = vi.fn(async () => undefined)
  const storingSessionCredentials: ForStoringSessionCredentials = {
    save: vi.fn(async () => undefined),
    find: vi.fn(async () => null),
    delete: deleteSession,
    prepareSelectedDatabaseUpdate: vi.fn(async () => ({ commit: vi.fn(async () => ({ committed: true })) })),
    rotateRefreshToken,
  }

  return { storingSessionCredentials, rotateRefreshToken, deleteSession }
}

function createFakeLogger() {
  const infoCalls: string[] = []
  const warnCalls: string[] = []

  const logger: Logger = {
    debug: vi.fn(),
    info: vi.fn(message => infoCalls.push(message)),
    warn: vi.fn(message => warnCalls.push(message)),
    error: vi.fn(),
    fatal: vi.fn(),
  }

  return { logger, infoCalls, warnCalls }
}

function createFakeLoggerContext() {
  const updates: LoggerContextUpdate[] = []
  const loggerContext: LoggerContext = { set: update => updates.push(update) }

  return { loggerContext, updates }
}

describe('RefreshTokenUseCase', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('debería rotar el refresh vigente: access nuevo y refresh nuevo con vida restante de la sesión', async () => {
    const tokens = createTokenManager()
    const { revokingTokens, revoke } = createFakeRevocationStore()
    const { storingSessionCredentials, rotateRefreshToken, deleteSession } = createFakeSessionStore({
      status: RefreshRotationStatus.Rotated,
    })
    const { logger, infoCalls } = createFakeLogger()
    const { loggerContext, updates } = createFakeLoggerContext()
    const useCase = new RefreshTokenUseCase(tokens, tokens, revokingTokens, logger, loggerContext, storingSessionCredentials, GRACE_SECONDS)

    const result = await useCase.execute('refresh-token')

    expect(rotateRefreshToken).toHaveBeenCalledWith(
      17,
      'session-42',
      'jti-1',
      { jti: expect.any(String), exp: NOW_SECONDS + 600 },
      GRACE_SECONDS,
    )
    const nextJti = vi.mocked(storingSessionCredentials.rotateRefreshToken).mock.calls[0][3].jti
    expect(tokens.createAccessToken).toHaveBeenCalledWith(17, 'analyst', 'session-42')
    expect(tokens.createRefreshToken).toHaveBeenCalledWith(17, 'analyst', 'session-42', nextJti, 600)
    expect(result).toEqual({ accessToken: 'access-token', refreshToken: `refresh:${nextJti}:600` })
    expect(revoke).not.toHaveBeenCalled()
    expect(deleteSession).not.toHaveBeenCalled()
    expect(infoCalls).toContain('[auth] Token de acceso renovado')
    expect(updates.some(update => update.auth?.status === 'authenticated')).toBe(true)
  })

  it('debería aceptar la gracia concurrente y re-firmar el refresh vigente sin rotar ni revocar', async () => {
    const tokens = createTokenManager()
    const { revokingTokens, revoke } = createFakeRevocationStore()
    const { storingSessionCredentials, deleteSession } = createFakeSessionStore({
      status: RefreshRotationStatus.Grace,
      current: RefreshTokenState.fromSnapshot({
        currentJti: 'jti-2',
        currentExp: NOW_SECONDS + 500,
        previousJti: 'jti-1',
        rotatedAt: NOW_SECONDS - 2,
      })!,
    })
    const { logger, infoCalls } = createFakeLogger()
    const { loggerContext } = createFakeLoggerContext()
    const useCase = new RefreshTokenUseCase(tokens, tokens, revokingTokens, logger, loggerContext, storingSessionCredentials, GRACE_SECONDS)

    const result = await useCase.execute('refresh-token')

    expect(tokens.createRefreshToken).toHaveBeenCalledWith(17, 'analyst', 'session-42', 'jti-2', 500)
    expect(result).toEqual({ accessToken: 'access-token', refreshToken: 'refresh:jti-2:500' })
    expect(revoke).not.toHaveBeenCalled()
    expect(deleteSession).not.toHaveBeenCalled()
    expect(infoCalls).toContain('[auth] Token de acceso renovado (gracia concurrente)')
  })

  it('debería revocar la sesión completa cuando detecta reuso del refresh', async () => {
    const tokens = createTokenManager()
    const { revokingTokens, revoke } = createFakeRevocationStore()
    const { storingSessionCredentials, deleteSession } = createFakeSessionStore({ status: RefreshRotationStatus.Reused })
    const { logger, warnCalls } = createFakeLogger()
    const { loggerContext, updates } = createFakeLoggerContext()
    const useCase = new RefreshTokenUseCase(tokens, tokens, revokingTokens, logger, loggerContext, storingSessionCredentials, GRACE_SECONDS)

    await expect(useCase.execute('refresh-token')).rejects.toBeInstanceOf(ForbiddenException)

    expect(deleteSession).toHaveBeenCalledWith(17, 'session-42')
    expect(revoke).not.toHaveBeenCalled()
    expect(tokens.createAccessToken).not.toHaveBeenCalled()
    expect(warnCalls.some(message => message.includes('Reuso de refresh token'))).toBe(true)
    expect(updates.some(update => update.auth?.reason === 'refresh_token_reused')).toBe(true)
  })

  it('debería rechazar un refresh revocado antes de rotar o consultar la sesión', async () => {
    const tokens = createTokenManager()
    const { revokingTokens } = createFakeRevocationStore({ isRevoked: vi.fn(async () => true) })
    const { storingSessionCredentials, rotateRefreshToken } = createFakeSessionStore({ status: RefreshRotationStatus.Rotated })
    const { logger, warnCalls } = createFakeLogger()
    const { loggerContext } = createFakeLoggerContext()
    const useCase = new RefreshTokenUseCase(tokens, tokens, revokingTokens, logger, loggerContext, storingSessionCredentials, GRACE_SECONDS)

    await expect(useCase.execute('refresh-token')).rejects.toBeInstanceOf(ForbiddenException)

    expect(revokingTokens.isRevoked).toHaveBeenCalledWith('jti-1')
    expect(rotateRefreshToken).not.toHaveBeenCalled()
    expect(warnCalls.some(message => message.includes('token revocado'))).toBe(true)
  })

  it('debería invalidar el refresh presentado y lanzar CacheCredentialNotFoundException cuando la sesión no existe', async () => {
    const tokens = createTokenManager()
    const { revokingTokens, revoke } = createFakeRevocationStore()
    const { storingSessionCredentials } = createFakeSessionStore({ status: RefreshRotationStatus.Missing })
    const { logger } = createFakeLogger()
    const { loggerContext } = createFakeLoggerContext()
    const useCase = new RefreshTokenUseCase(tokens, tokens, revokingTokens, logger, loggerContext, storingSessionCredentials, GRACE_SECONDS)

    await expect(useCase.execute('refresh-token')).rejects.toBeInstanceOf(CacheCredentialNotFoundException)

    expect(revoke).toHaveBeenCalledWith({ type: TokenTypeEnum.Refresh, jti: 'jti-1', userId: 17 }, 600)
    expect(tokens.createAccessToken).not.toHaveBeenCalled()
  })
})
