import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { cacheRepository } from '@core/cache'
import { credentialCipher } from '@core/crypto'
import { mssqlQueryGateway } from '@core/store/composition-root'
import { MssqlSysObjectIdRepositoryAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-sysobject-id-repository.adapter'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'

/*************************************
 * Inyección de dependencias PROXY
 *
 * Punto único de publicación del módulo sysobject: la resolución de IDs de
 * objetos se expone para que otros módulos la consuman sin conocer su adaptador.
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const sessionCredentialStore = new CacheStoringSessionCredentialsAdapter(cacheRepository, credentialCipher, JWT_REFRESH_TOKEN_TTL)
  const currentStoreContextResolver = new ResolvingCurrentStoreContextAdapter(sessionCredentialStore)

  // PROXY
  const sysobjectIdResolver = new MssqlSysObjectIdRepositoryAdapter(mssqlQueryGateway, currentStoreContextResolver)

  return { sysobjectIdResolver }
}

export const { sysobjectIdResolver } = compositionRoot()
