import { authRouter } from '@auth/infrastructure/adapters/driving/http-api/auth.router'
import { requireAuthentication } from '@auth/infrastructure/adapters/driving/proxies/composition-root'
import { busquedaRecienteRouter } from '@busqueda-reciente/infrastructure/adapters/driving/http-api/busqueda-reciente.router'
import { sqlDiagnosticsRouter } from '@sql-diagnostics/infrastructure/adapters/driving/http/sql-diagnostics.router'
// import { finLogRouter } from '@finlog/infrastructure/adapters/driving/http-api/fin-log.router'
import { sysObjectRouter } from '@sysobject/infrastructure/adapters/driving/http/sysobject.route'
import { Router } from 'express'

import { favoritoRouter } from '@/modules/favorito/infrastructure/adapters/driving/http-api/favorito.router'

import { healthRoute } from './health.route'

export function createAllRouter(): Router {
  const router = Router()

  router.use('/status', healthRoute())
  router.use('/api/v1/auth', authRouter(requireAuthentication))
  router.use('/api/v1/sysobject', sysObjectRouter(requireAuthentication))
  router.use('/api/v1/busqueda-reciente', busquedaRecienteRouter(requireAuthentication))
  router.use('/api/v1/favorito', favoritoRouter(requireAuthentication))
  router.use('/api/v1/sql-diagnostics', sqlDiagnosticsRouter(requireAuthentication))

  return router
}
