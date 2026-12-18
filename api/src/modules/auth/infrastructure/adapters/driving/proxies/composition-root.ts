import { VerifyAccessTokenUseCase } from '@auth/application/use-cases'
import {
  CacheSessionCredentialStoreAdapter,
  CacheTokenRevocationStoreAdapter,
  JwtTokenManagerAdapter,
} from '@auth/infrastructure/adapters/driven'
import { ValkeyCacheRepository } from '@core/cache/valkey-cache-repository'
import { createCredentialDecryptor } from '@core/crypto/create-credential-decryptor.factory'
import { createCredentialEncryptor } from '@core/crypto/create-credential-encryptor.factory'
import { loggerContext } from '@core/observability/infrastructure/context/logger-context.adapter'
import { logger } from '@core/observability/infrastructure/logging/logger-instance'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'

import { createRequireAuthentication } from './require-authentication'

/**********************************
 * Inyección de dependencias PROXY
 **********************************/
const compositionMock = () => {
  // DRIVEN
  const tokenManager = new JwtTokenManagerAdapter()
  const cacheRepository = new ValkeyCacheRepository()
  const tokenRevocationStore = new CacheTokenRevocationStoreAdapter(cacheRepository)
  // la elección texto plano / encriptado se decide en composición, no en la lógica del use-case
  const credentialDecryptor = createCredentialDecryptor()
  const credentialEncryptor = createCredentialEncryptor()
  const sessionCredentialStore = new CacheSessionCredentialStoreAdapter(
    cacheRepository,
    credentialEncryptor,
    credentialDecryptor,
    JWT_REFRESH_TOKEN_TTL,
  )

  // USE CASE: implementa el puerto ForVerifyingAccessToken directamente (sin service ni proxy intermedios)
  const verifyAccessToken = new VerifyAccessTokenUseCase(tokenManager, tokenRevocationStore, logger, loggerContext, sessionCredentialStore)

  return {
    verifyAccessToken,
  }
}

// Puerto ForVerifyingAccessToken, expuesto como superficie pública para los demás módulos.
export const { verifyAccessToken } = compositionMock()

// Guard de autenticación, expuesto como superficie pública para los demás módulos.
export const requireAuthentication = createRequireAuthentication(verifyAccessToken)
