import { CacheSessionCredentialStoreAdapter } from '@auth/infrastructure/adapters/driven/cache-session-credential-store.adapter'
import { CurrentStoreContextResolverAdapter } from '@auth/infrastructure/adapters/driven/current-store-context-resolver.adapter'
import { ValkeyCacheRepository } from '@core/cache/valkey-cache-repository'
import { createCredentialDecryptor } from '@core/crypto/create-credential-decryptor.factory'
import { createCredentialEncryptor } from '@core/crypto/create-credential-encryptor.factory'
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
  const cacheRepository = new ValkeyCacheRepository()
  const credentialDecryptor = createCredentialDecryptor()
  const credentialEncryptor = createCredentialEncryptor()
  const sessionCredentialStore = new CacheSessionCredentialStoreAdapter(
    cacheRepository,
    credentialEncryptor,
    credentialDecryptor,
    JWT_REFRESH_TOKEN_TTL,
  )
  const currentStoreContextResolver = new CurrentStoreContextResolverAdapter(sessionCredentialStore)

  // PROXY
  const sysobjectIdResolver = new MssqlSysObjectIdRepositoryAdapter(mssqlQueryGateway, currentStoreContextResolver)

  return { sysobjectIdResolver }
}

export const { sysobjectIdResolver } = compositionRoot()
