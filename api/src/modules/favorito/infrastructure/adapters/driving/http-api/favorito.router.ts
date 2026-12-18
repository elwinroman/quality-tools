import { type RequestHandler, type Router as ExpressRouter, Router } from 'express'

import { getAllFavoritosController, registerFavoritoController } from './composition-root'

export function favoritoRouter(requireAuthentication: RequestHandler): ExpressRouter {
  const router = Router()

  router.use(requireAuthentication)
  router.put('/', registerFavoritoController.run.bind(registerFavoritoController))
  router.get('/', getAllFavoritosController.run.bind(getAllFavoritosController))

  return router
}
