import * as Sentry from '@sentry/node'

import { SENTRY_DNS, SENTRY_REPORTING_ENABLED } from '@/config/enviroment'

/**
 * Integraciones que no se necesitan:
 * - OnUncaughtException / OnUnhandledRejection: los errores no capturados no se reportan
 *   porque el reporte pasa por el middleware de manejo de errores.
 * - Express: captura errores automáticamente y duplicaría el reporte del middleware,
 *   que además adjunta un contexto sanitizado.
 */
const IGNORED_INTEGRATIONS = new Set(['OnUncaughtException', 'OnUnhandledRejection', 'Express'])

if (SENTRY_REPORTING_ENABLED) {
  Sentry.init({
    dsn: SENTRY_DNS,
    integrations: integrations => integrations.filter(integration => !IGNORED_INTEGRATIONS.has(integration.name)),
    // Equivalente seguro al comportamiento previo (sendDefaultPii off): no se amplía
    // la recolección de datos que Sentry v11 activa por defecto.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: true,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: true,
      frameContextLines: 7,
    },
  })
}
