import { VerifyAccessTokenUseCase } from '@auth/application/use-cases'
import { CacheRevokingTokensAdapter, CacheStoringSessionCredentialsAdapter, JwtTokensAdapter } from '@auth/infrastructure/adapters/driven'
import { cacheRepository as keyValueStore } from '@core/cache'
import { credentialCipher } from '@core/crypto'
import { loggerContext } from '@core/observability/infrastructure/context/logger-context.adapter'
import { logger } from '@core/observability/infrastructure/logging/logger-instance'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'

import { createRequireAuthentication } from './require-authentication'

/**********************************
 * Inyección de dependencias PROXY
 **********************************/
const compositionMock = () => {
  // DRIVEN
  const tokens = new JwtTokensAdapter()
  const revokingTokens = new CacheRevokingTokensAdapter(keyValueStore)
  const storingSessionCredentials = new CacheStoringSessionCredentialsAdapter(keyValueStore, credentialCipher, JWT_REFRESH_TOKEN_TTL)

  // USE CASE: implementa el puerto ForVerifyingAccessToken directamente (sin service ni proxy intermedios)
  const verifyAccessToken = new VerifyAccessTokenUseCase(tokens, revokingTokens, logger, loggerContext, storingSessionCredentials)

  return {
    verifyAccessToken,
  }
}

// Puerto ForVerifyingAccessToken, expuesto como superficie pública para los demás módulos.
export const { verifyAccessToken } = compositionMock()

// Guard de autenticación, expuesto como superficie pública para los demás módulos.
export const requireAuthentication = createRequireAuthentication(verifyAccessToken, loggerContext)
