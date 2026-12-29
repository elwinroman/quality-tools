import { TokenExpiredException } from '@auth/application/exceptions'
import { VerifyAccessTokenUseCase } from '@auth/application/use-cases/verify-access-token.use-case'
import { ForRevokingTokens } from '@auth/domain/ports/driven/for-revoking-tokens.port'
import { ForStoringSessionCredentials } from '@auth/domain/ports/driven/for-storing-session-credentials.port'
import { ForVerifyingTokens } from '@auth/domain/ports/driven/for-verifying-tokens.port'
import { AccessTokenDecoded } from '@auth/domain/schemas/token'
import { RefreshRotationStatus } from '@auth/domain/value-objects/refresh-token-state'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException } from '@platform/exceptions/http/forbidden.exception'
import { Logger } from '@platform/logging/logger.port'
import { LoggerContext, LoggerContextUpdate } from '@platform/logging/logger-context.port'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { describe, expect, it, vi } from 'vitest'

// Guarda invertida: la factory de `vi.mock` solo se ejecuta si algún módulo del grafo
// de importación de este use-case toca `@/config/enviroment`. Que NO se ejecute es la
// prueba de que el desacople es real; si algo lo importa, el test falla en vez de
// levantar la configuración de entorno.
vi.mock('@/config/enviroment', () => {
  throw new Error('VerifyAccessTokenUseCase no debe importar @/config/enviroment')
})

/**
 * Fakes en memoria: la sección de credenciales se prueba inyectando puertos
 * semánticos, sin cargar `@platform/cache`, `@platform/store` ni la configuración de entorno.
 */
const DECODED: AccessTokenDecoded = {
  user_id: 42,
  username: 'analista',
  session_id: 'session-1',
  role: 'admin',
  type: 'access_token',
  jti: 'jti-1',
  expirationCountdown: 900,
}

function createFakeSessionCredentialStore(overrides: Partial<ForStoringSessionCredentials> = {}): ForStoringSessionCredentials {
  return {
    save: async () => undefined,
    find: async () => null,
    delete: async () => undefined,
    prepareSelectedDatabaseUpdate: async () => ({ commit: async () => ({ committed: true }) }),
    rotateRefreshToken: async () => ({ status: RefreshRotationStatus.Missing }),
    ...overrides,
  }
}

function createFakeVerifyingTokens(overrides: Partial<ForVerifyingTokens> = {}): ForVerifyingTokens {
  return {
    verifyAccessToken: () => DECODED,
    verifyRefreshToken: () => {
      throw new Error('verifyRefreshToken no debería invocarse')
    },
    ...overrides,
  }
}

function createFakeTokenRevocationStore(overrides: Partial<ForRevokingTokens> = {}): ForRevokingTokens {
  return {
    isRevoked: async () => false,
    revoke: async () => undefined,
    ...overrides,
  }
}

function createFakeLogger() {
  const debugCalls: string[] = []
  const warnCalls: string[] = []
  const infoCalls: string[] = []

  const logger: Logger = {
    debug: message => debugCalls.push(message),
    info: message => infoCalls.push(message),
    warn: message => warnCalls.push(message),
    error: () => undefined,
    fatal: () => undefined,
  }

  return { logger, debugCalls, warnCalls, infoCalls }
}

function createFakeLoggerContext() {
  const updates: LoggerContextUpdate[] = []
  const loggerContext: LoggerContext = { set: update => updates.push(update) }

  return { loggerContext, updates }
}

describe('VerifyAccessTokenUseCase', () => {
  describe('token vigente', () => {
    it('debería devolver el token decodificado y las credenciales del store', async () => {
      const store = {
        credentials: { host: 'database.local', database: 'quality', user: 'user', password: 'pass' },
        origin: CredentialOrigin.User,
      }
      const { logger, debugCalls, infoCalls } = createFakeLogger()
      const { loggerContext } = createFakeLoggerContext()
      const useCase = new VerifyAccessTokenUseCase(
        createFakeVerifyingTokens(),
        createFakeTokenRevocationStore(),
        logger,
        loggerContext,
        createFakeSessionCredentialStore({ find: async () => store }),
      )

      await expect(useCase.verifyAccessToken('token-vigente')).resolves.toEqual({ decoded: DECODED, store })
      expect(debugCalls).toEqual(['[auth] Token de acceso verificado'])
      expect(infoCalls).toEqual([])
    })
  })

  describe('token inválido o expirado', () => {
    it('debería marcar auth failed con expired_token cuando el token expiró', async () => {
      const expired = new TokenExpiredException('access_token')
      const { logger } = createFakeLogger()
      const { loggerContext, updates } = createFakeLoggerContext()
      const useCase = new VerifyAccessTokenUseCase(
        createFakeVerifyingTokens({
          verifyAccessToken: () => {
            throw expired
          },
        }),
        createFakeTokenRevocationStore(),
        logger,
        loggerContext,
        createFakeSessionCredentialStore(),
      )

      await expect(useCase.verifyAccessToken('token-expirado')).rejects.toBe(expired)
      expect(updates).toContainEqual({ auth: { status: 'failed', reason: 'expired_token' } })
    })

    it('debería marcar auth failed con invalid_token cuando el token es inválido', async () => {
      const invalid = new Error('token invalido')
      const { logger } = createFakeLogger()
      const { loggerContext, updates } = createFakeLoggerContext()
      const useCase = new VerifyAccessTokenUseCase(
        createFakeVerifyingTokens({
          verifyAccessToken: () => {
            throw invalid
          },
        }),
        createFakeTokenRevocationStore(),
        logger,
        loggerContext,
        createFakeSessionCredentialStore(),
      )

      await expect(useCase.verifyAccessToken('token-invalido')).rejects.toBe(invalid)
      expect(updates).toContainEqual({ auth: { status: 'failed', reason: 'invalid_token' } })
    })
  })

  describe('token revocado', () => {
    it('debería lanzar ForbiddenException sin llegar a consultar la credencial en caché', async () => {
      const verifyAccessToken = vi.fn(() => DECODED)
      const { logger, warnCalls } = createFakeLogger()
      const { loggerContext } = createFakeLoggerContext()
      const storingSessionCredentials = createFakeSessionCredentialStore({
        find: async () => {
          throw new Error('la credencial no debería consultarse cuando el token está revocado')
        },
      })
      const useCase = new VerifyAccessTokenUseCase(
        createFakeVerifyingTokens({ verifyAccessToken }),
        createFakeTokenRevocationStore({ isRevoked: async () => true }),
        logger,
        loggerContext,
        storingSessionCredentials,
      )

      await expect(useCase.verifyAccessToken('token-revocado')).rejects.toBeInstanceOf(ForbiddenException)
      expect(verifyAccessToken).toHaveBeenCalledWith('token-revocado')
      // El arreglo sólo captura nivel `warn`: fija a la vez el nivel y el mensaje del evento.
      expect(warnCalls).toEqual([`[auth] Se está intentando usar un token revocado. TYPE: ${DECODED.type} JTI: ${DECODED.jti}`])
    })
  })

  describe('credencial ausente en caché', () => {
    it('debería consultar el cache inyectado, blacklistear el jti y lanzar CacheCredentialNotFoundException', async () => {
      const { logger } = createFakeLogger()
      const { loggerContext, updates } = createFakeLoggerContext()
      const findCalls: Array<{ userId: number; sessionId: string }> = []
      const revoke = vi.fn(async () => undefined)
      const storingSessionCredentials = createFakeSessionCredentialStore({
        find: async (userId, sessionId) => {
          findCalls.push({ userId, sessionId })
          return null
        },
      })
      const useCase = new VerifyAccessTokenUseCase(
        createFakeVerifyingTokens(),
        createFakeTokenRevocationStore({ revoke }),
        logger,
        loggerContext,
        storingSessionCredentials,
      )

      await expect(useCase.verifyAccessToken('token-vigente')).rejects.toBeInstanceOf(CacheCredentialNotFoundException)

      expect(findCalls).toEqual([{ userId: DECODED.user_id, sessionId: DECODED.session_id }])

      expect(revoke).toHaveBeenCalledWith({ type: DECODED.type, jti: DECODED.jti, userId: DECODED.user_id }, DECODED.expirationCountdown)

      expect(updates.some(update => update.auth?.reason === 'cache_credentials_not_found')).toBe(true)
    })

    it('debería propagar el fallo de revocación en lugar de reemplazarlo por CacheCredentialNotFoundException', async () => {
      const revocationFailure = new Error('revocation failed')
      const { logger } = createFakeLogger()
      const { loggerContext } = createFakeLoggerContext()
      const useCase = new VerifyAccessTokenUseCase(
        createFakeVerifyingTokens(),
        createFakeTokenRevocationStore({
          revoke: async () => {
            throw revocationFailure
          },
        }),
        logger,
        loggerContext,
        createFakeSessionCredentialStore(),
      )

      await expect(useCase.verifyAccessToken('token-vigente')).rejects.toBe(revocationFailure)
    })
  })
})
