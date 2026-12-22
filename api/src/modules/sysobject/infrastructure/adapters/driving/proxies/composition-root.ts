import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { cacheRepository as keyValueStore } from '@core/cache'
import { credentialCipher } from '@core/crypto'
import { mssqlQueryGateway } from '@core/store/composition-root'
import { MssqlResolvingSysObjectIdsAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-resolving-sysobject-ids.adapter'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'

/*************************************
 * Inyección de dependencias PROXY
 *
 * Punto único de publicación del módulo sysobject: la resolución de IDs de
 * objetos se expone para que otros módulos la consuman sin conocer su adaptador.
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const storingSessionCredentials = new CacheStoringSessionCredentialsAdapter(keyValueStore, credentialCipher, JWT_REFRESH_TOKEN_TTL)
  const resolvingCurrentStoreContext = new ResolvingCurrentStoreContextAdapter(storingSessionCredentials)

  // PROXY
  const sysobjectIdResolver = new MssqlResolvingSysObjectIdsAdapter(mssqlQueryGateway, resolvingCurrentStoreContext)

  return { sysobjectIdResolver }
}

export const { sysobjectIdResolver } = compositionRoot()
