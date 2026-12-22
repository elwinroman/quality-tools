import { Router } from 'express'

/**
 * Endpoints de liveness/readiness para el orquestador (Kubernetes/PM2).
 *
 * No verifican dependencias: el monitoreo de servicios (Valkey, OTLP, Sentry)
 * pertenece a Grafana/Prometheus. Readiness es igual a liveness hasta que exista
 * una dependencia de correctitud que justifique frenar el tráfico.
 */
export function healthRoute(): Router {
  const router = Router()

  const status = () => ({
    status: 'ok',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  })

  router.get('/live', (_req, res) => res.status(200).json(status()))
  router.get('/ready', (_req, res) => res.status(200).json(status()))

  return router
}
