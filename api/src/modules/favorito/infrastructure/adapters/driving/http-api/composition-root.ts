import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { MssqlManagingUsersAdapter } from '@auth/infrastructure/adapters/driven/mssql-managing-users.adapter'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { cacheRepository as keyValueStore } from '@core/cache'
import { credentialCipher } from '@core/crypto'
import { logger } from '@core/observability/infrastructure/logging/logger-instance'
import { mssqlCommandGateway, mssqlQueryGateway } from '@core/store/composition-root'
import { FavoritoService } from '@favorito/application/favorito.service'
import { GetAllFavoritosUseCase } from '@favorito/application/use-cases/get-all-favorito.use-case'
import { RegisterFavoritoUseCase } from '@favorito/application/use-cases/register-favorito.use-case'
import { MssqlStoringFavoritosAdapter } from '@favorito/infrastructure/adapters/driven/mssql-storing-favoritos.adapter'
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
  const storingFavoritos = new MssqlStoringFavoritosAdapter(mssqlQueryGateway, mssqlCommandGateway)
  const storingSessionCredentials = new CacheStoringSessionCredentialsAdapter(keyValueStore, credentialCipher, JWT_REFRESH_TOKEN_TTL)
  const resolvingCurrentStoreContext = new ResolvingCurrentStoreContextAdapter(storingSessionCredentials)
  const resolvingObjectIds = new SysobjectIdResolverAdapter(sysobjectIdResolver)
  // El alcance necesita el server de instancia del usuario (cServer), resuelto desde dbo.Usuario.
  const managingUsers = new MssqlManagingUsersAdapter(mssqlQueryGateway, mssqlCommandGateway)

  // USE CASES
  const registerFavoritoUC = new RegisterFavoritoUseCase(storingFavoritos, logger)
  const getAllFavoritosUC = new GetAllFavoritosUseCase(storingFavoritos, resolvingObjectIds, logger)

  // SERVICE ORCHESTRATOR
  const service = new FavoritoService(registerFavoritoUC, getAllFavoritosUC)

  // CONTROLLERS
  const registerFavoritoController = new RegisterFavoritoController(service, resolvingCurrentStoreContext, managingUsers)
  const getAllFavoritosController = new GetAllFavoritosController(service, resolvingCurrentStoreContext, managingUsers)

  return { registerFavoritoController, getAllFavoritosController }
}

export const { registerFavoritoController, getAllFavoritosController } = compositionRoot()
