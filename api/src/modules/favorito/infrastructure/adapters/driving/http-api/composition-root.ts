import { resolvingCurrentStore, resolvingUserServer } from '@auth/infrastructure/adapters/driving/proxies/composition-root'
import { FavoritoService } from '@favorito/application/favorito.service'
import { GetAllFavoritosUseCase } from '@favorito/application/use-cases/get-all-favorito.use-case'
import { RegisterFavoritoUseCase } from '@favorito/application/use-cases/register-favorito.use-case'
import { MssqlStoringFavoritosAdapter } from '@favorito/infrastructure/adapters/driven/mssql-storing-favoritos.adapter'
import { SysobjectIdResolverAdapter } from '@favorito/infrastructure/adapters/driven/sysobject-id-resolver.adapter'
import { logger } from '@platform/observability/infrastructure/logging/logger-instance'
import { mssqlCommandGateway, mssqlQueryGateway } from '@platform/store/composition-root'
import { sysobjectIdResolver } from '@sysobject/infrastructure/adapters/driving/proxies/composition-root'

import { GetAllFavoritosController } from './controllers/get-all-favoritos/get-all-favoritos.controller'
import { RegisterFavoritoController } from './controllers/register-favorito/register-favorito.controller'

/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const storingFavoritos = new MssqlStoringFavoritosAdapter(mssqlQueryGateway, mssqlCommandGateway)
  const resolvingObjectIds = new SysobjectIdResolverAdapter(sysobjectIdResolver)

  // USE CASES
  const registerFavoritoUC = new RegisterFavoritoUseCase(storingFavoritos, logger)
  const getAllFavoritosUC = new GetAllFavoritosUseCase(storingFavoritos, resolvingObjectIds, logger)

  // SERVICE ORCHESTRATOR
  const service = new FavoritoService(registerFavoritoUC, getAllFavoritosUC)

  // CONTROLLERS
  const registerFavoritoController = new RegisterFavoritoController(service, resolvingCurrentStore, resolvingUserServer)
  const getAllFavoritosController = new GetAllFavoritosController(service, resolvingCurrentStore, resolvingUserServer)

  return { registerFavoritoController, getAllFavoritosController }
}

export const { registerFavoritoController, getAllFavoritosController } = compositionRoot()
