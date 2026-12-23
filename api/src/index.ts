import { ALLOWED_ORIGINS, PORT } from './config/enviroment'
import { authConnectionErrorTranslator } from './modules/auth/infrastructure/connection-error.translator'
import { shutdownLogger } from './platform/observability/infrastructure/logging/logger-instance'
import { shutdownTelemetry, startTelemetry } from './platform/observability/infrastructure/telemetry/opentelemetry-telemetry'
import { registerConnectionErrorTranslator } from './platform/store/connection-error-translator'

async function bootstrap(): Promise<void> {
  // La interpretación de negocio de los errores de conexión se registra antes de
  // que cualquier conexión pueda usarse: la plataforma queda genérica y auth aporta su regla.
  registerConnectionErrorTranslator(authConnectionErrorTranslator)

  // La autoinstrumentacion OTEL debe iniciar antes de importar Express/HTTP.
  startTelemetry()

  const [{ createAllRouter }, { Server }] = await Promise.all([import('./config/all.route'), import('./config/server.controller')])

  new Server({
    port: PORT,
    routes: createAllRouter(),
    allowedOrigins: ALLOWED_ORIGINS,
  }).start()
}

async function shutdown(): Promise<void> {
  // Cierre ordenado: permite hacer flush de logs/metricas/traces OTLP antes de terminar el proceso.
  await shutdownTelemetry()
  await shutdownLogger()
  process.exit(0)
}

void bootstrap()

// SIGINT: Ctrl+C local. SIGTERM: Docker/Kubernetes/PM2 solicitan apagado.
process.once('SIGINT', () => void shutdown())
process.once('SIGTERM', () => void shutdown())
