import { authRouter } from '@auth/infrastructure/adapters/driving/http-api/auth.router'
import { busquedaRecienteRouter } from '@busqueda-reciente/infrastructure/adapters/driving/http-api/busqueda-reciente.router'
// import { finLogRouter } from '@finlog/infrastructure/adapters/driving/http-api/fin-log.router'
import { sysObjectRouter } from '@sysobject/infrastructure/adapters/driving/http/sysobject.route'
import { Router } from 'express'

import { favoritoRouter } from '@/modules/favorito/infrastructure/adapters/driving/http-api/favorito.router'
import { healthRouter } from '@/modules/health/infrastructure/adapters/driving/http/health.router'
import { performanceRouter } from '@/modules/performance/infrastructure/adapters/driving/http/performance.router'

export function createAllRouter(): Router {
  const router = Router()

  router.use('/status', healthRouter())
  router.use('/api/v1/auth', authRouter())
  router.use('/api/v1/sysobject', sysObjectRouter())
  router.use('/api/v1/busqueda-reciente', busquedaRecienteRouter())
  router.use('/api/v1/favorito', favoritoRouter())
  router.use('/api/v1/performance', performanceRouter())

  return router
}
