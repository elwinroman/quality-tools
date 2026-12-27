import { type RequestHandler, type Router as ExpressRouter, Router } from 'express'

import { getObjectQueriesController, getQueryStoreOptionsController } from './composition-root'

export function sqlDiagnosticsRouter(requireAuthentication: RequestHandler): ExpressRouter {
  const router = Router()

  router.use(requireAuthentication)
  router.get('/query-store/options', getQueryStoreOptionsController.run.bind(getQueryStoreOptionsController))
  router.get('/query-store/object-queries', getObjectQueriesController.run.bind(getObjectQueriesController))

  return router
}
