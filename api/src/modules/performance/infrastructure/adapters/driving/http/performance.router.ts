import { verifyTokenMiddleware } from '@auth/infrastructure/adapters/driving/http-api/verify-token.middleware'
import { type Router as ExpressRouter, Router } from 'express'

import { getQueryStoreOptionsController } from './composition-root'

export function performanceRouter(): ExpressRouter {
  const router = Router()

  router.get('/query-store/options', verifyTokenMiddleware, getQueryStoreOptionsController.run.bind(getQueryStoreOptionsController))

  return router
}
