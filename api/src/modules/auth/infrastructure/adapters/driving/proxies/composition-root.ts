import { VerifyAccessTokenUseCase } from '@auth/application/use-cases'
import {
  CacheRevokingTokensAdapter,
  CacheStoringSessionCredentialsAdapter,
  JwtTokensAdapter,
  MssqlManagingUsersAdapter,
} from '@auth/infrastructure/adapters/driven'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { cacheRepository as keyValueStore } from '@platform/cache'
import { FailClosedCache } from '@platform/cache/cache'
import { credentialCipher } from '@platform/crypto'
import { loggerContext } from '@platform/logging/logger-context.adapter'
import { logger } from '@platform/logging/logger-instance'
import { mssqlCommandGateway, mssqlQueryGateway } from '@platform/store/composition-root'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'

import { createRequireAuthentication } from './require-authentication'
import { ResolvingCurrentStoreProxy } from './resolving-current-store.proxy'
import { ResolvingUserServerProxy } from './resolving-user-server.proxy'

/**********************************
 * Inyección de dependencias PROXY
 **********************************/
const compositionMock = () => {
  // DRIVEN
  const tokens = new JwtTokensAdapter()
  const cache = new FailClosedCache(keyValueStore)
  const revokingTokens = new CacheRevokingTokensAdapter(cache)
  const storingSessionCredentials = new CacheStoringSessionCredentialsAdapter(cache, credentialCipher, JWT_REFRESH_TOKEN_TTL)
  const resolvingCurrentStoreContext = new ResolvingCurrentStoreContextAdapter(storingSessionCredentials)
  const managingUsers = new MssqlManagingUsersAdapter(mssqlQueryGateway, mssqlCommandGateway)

  // USE CASE: implementa el puerto ForVerifyingAccessToken directamente (sin service ni proxy intermedios)
  const verifyAccessToken = new VerifyAccessTokenUseCase(tokens, revokingTokens, logger, loggerContext, storingSessionCredentials)

  // PROXY driving: traducen la sesión de auth a la superficie pública para los demás módulos
  const resolvingCurrentStore = new ResolvingCurrentStoreProxy(resolvingCurrentStoreContext)
  const resolvingUserServer = new ResolvingUserServerProxy(managingUsers)

  return {
    verifyAccessToken,
    resolvingCurrentStore,
    resolvingUserServer,
  }
}

// Capacidades de auth expuestas como superficie pública para los demás módulos.
export const { verifyAccessToken, resolvingCurrentStore, resolvingUserServer } = compositionMock()

// Guard de autenticación, expuesto como superficie pública para los demás módulos.
export const requireAuthentication = createRequireAuthentication(verifyAccessToken, loggerContext)
