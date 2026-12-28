import { ALLOWED_ORIGINS, PORT } from './config/enviroment'
import { shutdownLogger } from './platform/logging/logger-instance'
import { shutdownTelemetry, startTelemetry } from './platform/observability/opentelemetry/telemetry'
import { registerConnectionErrorTranslator } from './platform/store/connection-error-translator'

let stopAuditQueueConsumer: (() => Promise<void>) | null = null

async function bootstrap(): Promise<void> {
  // La autoinstrumentacion OTEL debe iniciar antes de importar Express/HTTP y antes de
  // cargar librerias instrumentadas (mssql carga tedious al importarse).
  startTelemetry()

  // La interpretación de negocio de los errores de conexión se registra antes de
  // que cualquier conexión pueda usarse: la plataforma queda genérica y auth aporta su regla.
  // Se importa despues de startTelemetry porque el traductor carga mssql.
  const { authConnectionErrorTranslator } = await import('./modules/auth/infrastructure/connection-error.translator')
  registerConnectionErrorTranslator(authConnectionErrorTranslator)

  const [{ createAllRouter }, { Server }, auditConsumer] = await Promise.all([
    import('./config/all.route'),
    import('./config/server.controller'),
    import('./config/audit-queue-consumer'),
  ])

  // Consumidor de auditoría en segundo plano (no bloquea el arranque del servidor).
  auditConsumer.startAuditQueueConsumer()
  stopAuditQueueConsumer = auditConsumer.stopAuditQueueConsumer

  new Server({
    port: PORT,
    routes: createAllRouter(),
    allowedOrigins: ALLOWED_ORIGINS,
  }).start()
}

async function shutdown(): Promise<void> {
  // Cierre ordenado: deja terminar el mensaje en curso y hace flush de logs/metricas/traces OTLP.
  await stopAuditQueueConsumer?.()
  await shutdownTelemetry()
  await shutdownLogger()
  process.exit(0)
}

void bootstrap()

// SIGINT: Ctrl+C local. SIGTERM: Docker/Kubernetes/PM2 solicitan apagado.
process.once('SIGINT', () => void shutdown())
process.once('SIGTERM', () => void shutdown())
