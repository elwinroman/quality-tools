import { resolvingCurrentStore, verifyAccessToken } from '@auth/infrastructure/adapters/driving/proxies/composition-root'
import { logger } from '@platform/logging/logger-instance'
import { auditQueuePublisher } from '@platform/queue/composition-root'
import { mssqlCommandGateway, mssqlQueryGateway } from '@platform/store/composition-root'
import { SysObjectService } from '@sysobject/application/sysobject.service'
import { SysObjectRelationsService } from '@sysobject/application/sysobject-relations.service'
import { GetProdSysObjectUseCase } from '@sysobject/application/use-cases/get-prod-sysobject.use-case'
import { GetSysObjectUseCase } from '@sysobject/application/use-cases/get-sysobject.use-case'
import { GetSysObjectDependenciesUseCase } from '@sysobject/application/use-cases/get-sysobject-dependencies.use-case'
import { GetSysObjectDependentsUseCase } from '@sysobject/application/use-cases/get-sysobject-dependents.use-case'
import { GetSysUsertableUseCase } from '@sysobject/application/use-cases/get-sysusertable.use-case'
import { RegisterSearchAuditUseCase } from '@sysobject/application/use-cases/register-search-audit.use-case'
import { SearchSuggestionsUseCase } from '@sysobject/application/use-cases/search-suggestions.use-case'
import { MssqlQueryingProdSysObjectAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-querying-prod-sysobject.adapter'
import { MssqlQueryingSysObjectAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-querying-sysobject.adapter'
import { MssqlQueryingSysObjectRelationsAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-querying-sysobject-relations.adapter'
import { MssqlQueryingSysUsertableAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-querying-sysusertable.adapter'
import { MssqlRecordingSearchAuditAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-recording-search-audit.adapter'
import { QueuedRecordingSearchAuditAdapter } from '@sysobject/infrastructure/adapters/driven/queued-recording-search-audit.adapter'
import { RegisterBusquedaRecienteProxyAdapter } from '@sysobject/infrastructure/adapters/driven/register-busqueda-reciente-proxy.adapter'

import { GetProdSysObjectController } from './get-prod-sysobject/get-prod-sysobject.controller'
import { GetSysObjectController } from './get-sysobject/get-sysobject.controller'
import { GetSysObjectDependenciesController } from './get-sysobject-dependencies/get-sysobject-dependencies.controller'
import { GetSysObjectDependentsController } from './get-sysobject-dependents/get-sysobject-dependents.controller'
import { GetSysUsertableController } from './get-sysusertable/get-sysusertable.controller'
import { SearchSuggestionsController } from './search-suggestions/search-suggestions.controller'
/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionMock = () => {
  // DRIVEN
  const queryingSysObject = new MssqlQueryingSysObjectAdapter(mssqlQueryGateway, resolvingCurrentStore)
  const queryingSysObjectRelations = new MssqlQueryingSysObjectRelationsAdapter(mssqlQueryGateway, resolvingCurrentStore)
  const queryingSysUsertable = new MssqlQueryingSysUsertableAdapter(mssqlQueryGateway, resolvingCurrentStore)
  const queryingProdSysObject = new MssqlQueryingProdSysObjectAdapter(mssqlQueryGateway)
  const recordingSearchAudit = new QueuedRecordingSearchAuditAdapter(
    auditQueuePublisher,
    new MssqlRecordingSearchAuditAdapter(mssqlCommandGateway),
    logger,
  )
  // proxy
  const registeringBusquedaReciente = new RegisterBusquedaRecienteProxyAdapter()

  // USE CASES
  const registerSearchAuditUseCase = new RegisterSearchAuditUseCase(recordingSearchAudit, logger)

  const getSysObjectUseCase = new GetSysObjectUseCase(queryingSysObject, registerSearchAuditUseCase, registeringBusquedaReciente, logger) // se pasa el contexto para el registro de LOGs de búsqueda
  const searchSuggestionsUseCase = new SearchSuggestionsUseCase(queryingSysObject, logger)
  const getSysObjectDependentsUseCase = new GetSysObjectDependentsUseCase(queryingSysObjectRelations, logger)
  const getSysObjectDependenciesUseCase = new GetSysObjectDependenciesUseCase(queryingSysObjectRelations, logger)
  const getSysUsertableUseCase = new GetSysUsertableUseCase(
    queryingSysUsertable,
    registerSearchAuditUseCase,
    registeringBusquedaReciente,
    logger,
  )
  const getProdSysObjectUseCase = new GetProdSysObjectUseCase(queryingProdSysObject, registerSearchAuditUseCase, logger)

  // SERVICE ORCHESTRATOR
  const sysObjectService = new SysObjectService(getSysObjectUseCase, getSysUsertableUseCase, getProdSysObjectUseCase)
  const sysObjectRelationsService = new SysObjectRelationsService(getSysObjectDependentsUseCase, getSysObjectDependenciesUseCase)

  // CONTROLLERS
  const searchSuggestionsController = new SearchSuggestionsController(searchSuggestionsUseCase)
  const getSysObjectController = new GetSysObjectController(sysObjectService, resolvingCurrentStore)
  const getSysUsertableController = new GetSysUsertableController(sysObjectService, resolvingCurrentStore)
  const getProdSysObjectController = new GetProdSysObjectController(sysObjectService, verifyAccessToken)
  const getSysObjectDependentsController = new GetSysObjectDependentsController(sysObjectRelationsService)
  const getSysObjectDependenciesController = new GetSysObjectDependenciesController(sysObjectRelationsService)

  return {
    getSysObjectController,
    searchSuggestionsController,
    getSysUsertableController,
    getProdSysObjectController,
    getSysObjectDependentsController,
    getSysObjectDependenciesController,
  }
}
export const {
  getSysObjectController,
  searchSuggestionsController,
  getSysUsertableController,
  getProdSysObjectController,
  getSysObjectDependentsController,
  getSysObjectDependenciesController,
} = compositionMock()
