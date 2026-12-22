import { type RequestHandler, type Router as ExpressRouter, Router } from 'express'

import {
  getProdSysObjectController,
  getSysObjectController,
  getSysObjectDependenciesController,
  getSysObjectDependentsController,
  getSysUsertableController,
  searchSuggestionsController,
} from './composition-root'

export function sysObjectRouter(requireAuthentication: RequestHandler): ExpressRouter {
  const router = Router()

  // Opcional: consulta anónima permitida (el controller valida el token si viene)
  router.get('/prod', getProdSysObjectController.run.bind(getProdSysObjectController))

  // Protegidos (requieren autenticación)
  router.use(requireAuthentication)
  router.get('/search', searchSuggestionsController.run.bind(searchSuggestionsController))
  router.get('/by-name', getSysObjectController.run.bind(getSysObjectController))
  router.get('/usertable/by-name', getSysUsertableController.run.bind(getSysUsertableController))
  router.get('/references', getSysObjectDependentsController.run.bind(getSysObjectDependentsController))
  router.get('/dependencies', getSysObjectDependenciesController.run.bind(getSysObjectDependenciesController))

  return router
}
