import { type RequestHandler, type Router as ExpressRouter, Router } from 'express'

import {
  checkSessionController,
  listDatabasesController,
  loginController,
  logoutController,
  refreshTokenController,
  switchDatabaseController,
} from './composition-root'

export function authRouter(requireAuthentication: RequestHandler): ExpressRouter {
  const router = Router()

  // Públicos, opcionales y autovalidantes
  router.post('/login', loginController.run.bind(loginController))
  router.post('/refresh-token', refreshTokenController.run.bind(refreshTokenController))
  router.post('/databases', listDatabasesController.run.bind(listDatabasesController))
  router.post('/logout', logoutController.run.bind(logoutController))

  // Protegidos (requieren autenticación)
  router.use(requireAuthentication)
  router.get('/check-session', checkSessionController.run.bind(checkSessionController))
  router.patch('/switch-database', switchDatabaseController.run.bind(switchDatabaseController))

  return router
}
