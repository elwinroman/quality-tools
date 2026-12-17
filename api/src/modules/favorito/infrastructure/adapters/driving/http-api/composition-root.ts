import { CacheSessionCredentialStoreAdapter } from '@auth/infrastructure/adapters/driven/cache-session-credential-store.adapter'
import { CurrentStoreContextResolverAdapter } from '@auth/infrastructure/adapters/driven/current-store-context-resolver.adapter'
import { MssqlUserRepositoryAdapter } from '@auth/infrastructure/adapters/driven/mssql-user-repository.adapter'
import { ValkeyCacheRepository } from '@core/cache/valkey-cache-repository'
import { createCredentialDecryptor } from '@core/crypto/create-credential-decryptor.factory'
import { createCredentialEncryptor } from '@core/crypto/create-credential-encryptor.factory'
import { logger } from '@core/observability/infrastructure/logging/logger-instance'
import { mssqlCommandGateway, mssqlQueryGateway } from '@core/store/composition-root'
import { FavoritoService } from '@favorito/application/favorito.service'
import { GetAllFavoritosUseCase } from '@favorito/application/use-cases/get-all-favorito.use-case'
import { RegisterFavoritoUseCase } from '@favorito/application/use-cases/register-favorito.use-case'
import { MSSQLFavoritoRepositoryAdapter } from '@favorito/infrastructure/adapters/driven/mssql-favorito-repository.adapter'
import { SysobjectIdResolverAdapter } from '@favorito/infrastructure/adapters/driven/sysobject-id-resolver.adapter'
import { sysobjectIdResolver } from '@sysobject/infrastructure/adapters/driving/proxies/composition-root'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'

import { GetAllFavoritosController } from './controllers/get-all-favoritos/get-all-favoritos.controller'
import { RegisterFavoritoController } from './controllers/register-favorito/register-favorito.controller'

/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const repository = new MSSQLFavoritoRepositoryAdapter(mssqlQueryGateway, mssqlCommandGateway) // repositorio de favorito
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
  const sysobjectRepository = new SysobjectIdResolverAdapter(sysobjectIdResolver)
  // El alcance necesita el server de instancia del usuario (cServer), resuelto desde dbo.Usuario.
  const userRepository = new MssqlUserRepositoryAdapter(mssqlQueryGateway, mssqlCommandGateway)

  // USE CASES
  const registerFavoritoUC = new RegisterFavoritoUseCase(repository, logger)
  const getAllFavoritosUC = new GetAllFavoritosUseCase(repository, sysobjectRepository, logger)

  // SERVICE ORCHESTRATOR
  const service = new FavoritoService(registerFavoritoUC, getAllFavoritosUC)

  // CONTROLLERS
  const registerFavoritoController = new RegisterFavoritoController(service, currentStoreContextResolver, userRepository)
  const getAllFavoritosController = new GetAllFavoritosController(service, currentStoreContextResolver, userRepository)

  return { registerFavoritoController, getAllFavoritosController }
}

export const { registerFavoritoController, getAllFavoritosController } = compositionRoot()
