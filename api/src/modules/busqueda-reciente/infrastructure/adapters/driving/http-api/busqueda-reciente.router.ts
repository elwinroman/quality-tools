import { type RequestHandler, type Router as ExpressRouter, Router } from 'express'

import { deleteBusquedaRecienteController, getAllBusquedaRecienteController } from './composition-root'

export function busquedaRecienteRouter(requireAuthentication: RequestHandler): ExpressRouter {
  const router = Router()

  router.use(requireAuthentication)
  router.get('/', getAllBusquedaRecienteController.run.bind(getAllBusquedaRecienteController))
  router.delete('/:id', deleteBusquedaRecienteController.run.bind(deleteBusquedaRecienteController))

  return router
}
