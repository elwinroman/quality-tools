import { LogoutUseCase } from '@auth/application/use-cases/logout.use-case'
import { ForRevokingTokens, RevocableToken } from '@auth/domain/ports/driven/for-revoking-tokens.port'
import { ForStoringSessionCredentials } from '@auth/domain/ports/driven/for-storing-session-credentials.port'
import { ForVerifyingTokens } from '@auth/domain/ports/driven/for-verifying-tokens.port'
import { AccessTokenDecoded, LogoutTokens, RefreshTokenDecoded, TokenTypeEnum } from '@auth/domain/schemas/token'
import { RefreshRotationStatus } from '@auth/domain/value-objects/refresh-token-state'
import { Logger } from '@platform/logging/logger.port'
import { LoggerContext, LoggerContextUpdate } from '@platform/logging/logger-context.port'
import { describe, expect, it } from 'vitest'

interface RevocationCall {
  token: RevocableToken
  expiresInSeconds: number
}

function createFakeVerifyingTokens(overrides: Partial<ForVerifyingTokens> = {}): ForVerifyingTokens {
  return {
    verifyAccessToken: () => DECODED_ACCESS_TOKEN,
    verifyRefreshToken: () => DECODED_REFRESH_TOKEN,
    ...overrides,
  }
}

function createFakeTokenRevocationStore(onRevoke?: (token: RevocableToken) => void) {
  const revocationCalls: RevocationCall[] = []

  const revokingTokens: ForRevokingTokens = {
    isRevoked: async () => false,
    revoke: async (token, expiresInSeconds) => {
      revocationCalls.push({ token, expiresInSeconds })
      onRevoke?.(token)
    },
  }

  return { revokingTokens, revocationCalls }
}

function createFakeSessionStore() {
  const deleteCalls: Array<{ userId: number; sessionId: string }> = []

  const storingSessionCredentials: ForStoringSessionCredentials = {
    save: async () => undefined,
    find: async () => null,
    delete: async (userId, sessionId) => {
      deleteCalls.push({ userId, sessionId })
    },
    prepareSelectedDatabaseUpdate: async () => ({ commit: async () => ({ committed: true }) }),
    rotateRefreshToken: async () => ({ status: RefreshRotationStatus.Missing }),
  }

  return { storingSessionCredentials, deleteCalls }
}

function createFakeLogger() {
  const infoCalls: string[] = []

  const logger: Logger = {
    debug: () => undefined,
    info: message => {
      infoCalls.push(message)
    },
    warn: () => undefined,
    error: () => undefined,
    fatal: () => undefined,
  }

  return { logger, infoCalls }
}

function createFakeLoggerContext() {
  const updates: LoggerContextUpdate[] = []

  const loggerContext: LoggerContext = {
    set: context => {
      updates.push(context)
    },
  }

  return { loggerContext, updates }
}

const DECODED_ACCESS_TOKEN: AccessTokenDecoded = {
  user_id: 42,
  username: 'analista',
  session_id: 'session-1',
  role: 'analista',
  type: TokenTypeEnum.Access,
  jti: 'access-jti-1',
  expirationCountdown: 300,
}

const DECODED_REFRESH_TOKEN: RefreshTokenDecoded = {
  user_id: 42,
  username: 'analista',
  session_id: 'session-1',
  type: TokenTypeEnum.Refresh,
  jti: 'refresh-jti-1',
  expirationCountdown: 900,
}

const TOKENS: LogoutTokens = {
  accessToken: 'raw-access-token',
  refreshToken: 'raw-refresh-token',
}

describe('LogoutUseCase', () => {
  describe('cierre de sesión correcto', () => {
    it('debería verificar ambos tokens y escribir sus entradas en la blacklist', async () => {
      const operations: string[] = []
      const verifiedAccessTokens: string[] = []
      const verifiedRefreshTokens: string[] = []
      const tokens = createFakeVerifyingTokens({
        verifyAccessToken: accessToken => {
          operations.push('verify-access')
          verifiedAccessTokens.push(accessToken)
          return DECODED_ACCESS_TOKEN
        },
        verifyRefreshToken: refreshToken => {
          operations.push('verify-refresh')
          verifiedRefreshTokens.push(refreshToken)
          return DECODED_REFRESH_TOKEN
        },
      })
      const { revokingTokens, revocationCalls } = createFakeTokenRevocationStore(token => {
        operations.push(`revoke-${token.type}`)
      })
      const { logger } = createFakeLogger()
      const { loggerContext } = createFakeLoggerContext()
      const { storingSessionCredentials, deleteCalls } = createFakeSessionStore()
      const useCase = new LogoutUseCase(revokingTokens, tokens, storingSessionCredentials, logger, loggerContext)

      await useCase.execute(TOKENS)

      expect(verifiedAccessTokens).toEqual([TOKENS.accessToken])
      expect(verifiedRefreshTokens).toEqual([TOKENS.refreshToken])
      expect(operations).toEqual(['verify-refresh', 'verify-access', 'revoke-access_token', 'revoke-refresh_token'])
      expect(deleteCalls).toEqual([{ userId: DECODED_ACCESS_TOKEN.user_id, sessionId: DECODED_ACCESS_TOKEN.session_id }])
      expect(revocationCalls).toEqual([
        {
          token: {
            type: DECODED_ACCESS_TOKEN.type,
            jti: DECODED_ACCESS_TOKEN.jti,
            userId: DECODED_ACCESS_TOKEN.user_id,
          },
          expiresInSeconds: DECODED_ACCESS_TOKEN.expirationCountdown,
        },
        {
          token: {
            type: DECODED_REFRESH_TOKEN.type,
            jti: DECODED_REFRESH_TOKEN.jti,
            userId: DECODED_REFRESH_TOKEN.user_id,
          },
          expiresInSeconds: DECODED_REFRESH_TOKEN.expirationCountdown,
        },
      ])
    })

    it('debería fijar el contexto de log a partir del access token decodificado', async () => {
      const { revokingTokens } = createFakeTokenRevocationStore()
      const { logger } = createFakeLogger()
      const { loggerContext, updates } = createFakeLoggerContext()
      const { storingSessionCredentials } = createFakeSessionStore()
      const useCase = new LogoutUseCase(revokingTokens, createFakeVerifyingTokens(), storingSessionCredentials, logger, loggerContext)

      await useCase.execute(TOKENS)

      expect(updates).toEqual([
        {
          auth: { status: 'authenticated' },
          user: {
            userId: DECODED_ACCESS_TOKEN.user_id,
            username: DECODED_ACCESS_TOKEN.username,
            role: DECODED_ACCESS_TOKEN.role,
          },
          session: {
            id: DECODED_ACCESS_TOKEN.session_id,
            jti: DECODED_ACCESS_TOKEN.jti,
            type: DECODED_ACCESS_TOKEN.type,
            expirationCountdown: DECODED_ACCESS_TOKEN.expirationCountdown,
          },
        },
      ])
    })

    it('debería registrar el cierre y devolver el mensaje de sesión cerrada', async () => {
      const { revokingTokens } = createFakeTokenRevocationStore()
      const { logger, infoCalls } = createFakeLogger()
      const { loggerContext } = createFakeLoggerContext()
      const { storingSessionCredentials } = createFakeSessionStore()
      const useCase = new LogoutUseCase(revokingTokens, createFakeVerifyingTokens(), storingSessionCredentials, logger, loggerContext)

      await expect(useCase.execute(TOKENS)).resolves.toEqual({ message: 'Sesión cerrada correctamente.' })
      // El arreglo sólo captura nivel `info`: fija a la vez el nivel y el mensaje del evento.
      expect(infoCalls).toEqual(['[auth] Sesión cerrada correctamente'])
    })
  })

  describe('access ausente o expirado', () => {
    it('debería cerrar la sesión con el refresh válido aunque el access haya expirado', async () => {
      const { revokingTokens, revocationCalls } = createFakeTokenRevocationStore()
      const tokens = createFakeVerifyingTokens({
        verifyAccessToken: () => {
          throw new Error('TokenExpiredError')
        },
      })
      const { logger, infoCalls } = createFakeLogger()
      const { loggerContext } = createFakeLoggerContext()
      const { storingSessionCredentials, deleteCalls } = createFakeSessionStore()
      const useCase = new LogoutUseCase(revokingTokens, tokens, storingSessionCredentials, logger, loggerContext)

      await expect(useCase.execute(TOKENS)).resolves.toEqual({ message: 'Sesión cerrada correctamente.' })

      expect(revocationCalls).toEqual([
        {
          token: {
            type: DECODED_REFRESH_TOKEN.type,
            jti: DECODED_REFRESH_TOKEN.jti,
            userId: DECODED_REFRESH_TOKEN.user_id,
          },
          expiresInSeconds: DECODED_REFRESH_TOKEN.expirationCountdown,
        },
      ])
      expect(deleteCalls).toEqual([{ userId: DECODED_REFRESH_TOKEN.user_id, sessionId: DECODED_REFRESH_TOKEN.session_id }])
      expect(infoCalls).toHaveLength(1)
    })
  })

  describe('refresh inválido', () => {
    it('debería propagar el error y no escribir en la blacklist cuando falla la verificación del refresh', async () => {
      const tokens = createFakeVerifyingTokens({
        verifyRefreshToken: () => {
          throw new Error('token inválido')
        },
      })
      const { revokingTokens, revocationCalls } = createFakeTokenRevocationStore()
      const { logger, infoCalls } = createFakeLogger()
      const { loggerContext } = createFakeLoggerContext()
      const { storingSessionCredentials, deleteCalls } = createFakeSessionStore()
      const useCase = new LogoutUseCase(revokingTokens, tokens, storingSessionCredentials, logger, loggerContext)

      await expect(useCase.execute(TOKENS)).rejects.toThrow('token inválido')
      expect(revocationCalls).toHaveLength(0)
      expect(deleteCalls).toHaveLength(0)
      expect(infoCalls).toHaveLength(0)
    })
  })

  it('debería propagar el fallo de revocación de access sin revocar refresh ni registrar el éxito', async () => {
    const revocationFailure = new Error('revocation failed')
    const revokeCalls: RevocableToken[] = []
    const revokingTokens: ForRevokingTokens = {
      isRevoked: async () => false,
      revoke: async token => {
        revokeCalls.push(token)
        throw revocationFailure
      },
    }
    const { logger, infoCalls } = createFakeLogger()
    const { loggerContext } = createFakeLoggerContext()
    const { storingSessionCredentials, deleteCalls } = createFakeSessionStore()
    const useCase = new LogoutUseCase(revokingTokens, createFakeVerifyingTokens(), storingSessionCredentials, logger, loggerContext)

    await expect(useCase.execute(TOKENS)).rejects.toBe(revocationFailure)

    expect(revokeCalls).toEqual([{ type: DECODED_ACCESS_TOKEN.type, jti: DECODED_ACCESS_TOKEN.jti, userId: DECODED_ACCESS_TOKEN.user_id }])
    expect(deleteCalls).toHaveLength(0)
    expect(infoCalls).toHaveLength(0)
  })
})
