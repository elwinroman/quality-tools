import { getRequestLogContext } from '@platform/observability/infrastructure/context/request-log-context.storage'
import { getDatabaseErrorAnnotation } from '@platform/store/schemas/database-error'
import * as Sentry from '@sentry/node'

import { SENTRY_REPORTING_ENABLED } from '@/config/enviroment'

import { TechnicalError } from '../exceptions/technical-error'

/** Límite de caracteres del statement que se adjunta al evento de Sentry. */
export const SENTRY_STATEMENT_MAX_LENGTH = 2000

/** Marca visible de que el statement fue recortado antes de enviarse. */
export const SENTRY_STATEMENT_TRUNCATION_MARKER = '… [statement truncated]'

/** Clave del contexto de Sentry que describe la operación de base de datos que falló. */
export const SENTRY_DATABASE_OPERATION_CONTEXT = 'Database operation'

/**
 * Recorta el statement al límite configurado y agrega una marca cuando hubo recorte.
 * Se adjunta como contexto del evento: nunca en el mensaje ni en el stack.
 */
export function truncateStatementForSentry(statement: string): string {
  if (statement.length <= SENTRY_STATEMENT_MAX_LENGTH) return statement

  return `${statement.slice(0, SENTRY_STATEMENT_MAX_LENGTH)}${SENTRY_STATEMENT_TRUNCATION_MARKER}`
}

export function sentryScopeError(err: unknown) {
  if (!SENTRY_REPORTING_ENABLED) return

  Sentry.withScope(scope => {
    const context = getRequestLogContext()

    if (!context) throw new Error('No hay contexto activo para logger. Usa el middleware inicial para crear uno.')

    // Datos del request manuales (sin sensibles)
    const requestData = {
      method: context.source.method,
      url: context.source.url,
      query: context.request?.query,
      headers: {
        'user-agent': context?.request?.headers['user-agent'] ?? 'N/A',
        host: context.request?.headers['host'] ?? 'N/A',
      },
      data: context.request?.body ? sanitizeRequestBody(context.request.body) : undefined,
    }

    scope.addEventProcessor(event => {
      event.request = requestData
      return event
    })

    // Establece correlationId como tag y como trace id
    const correlationId = context?.correlationId || 'N/A'

    scope.setTag('correlation_id', correlationId)
    scope.setTransactionName(context.source.url)

    // Contexto del usuario
    scope.setUser({
      id: context.user?.userId?.toString(),
      username: context.user?.username,
    })

    // Contexto con más detalle
    scope.setContext('Detalle Usuario', {
      authStatus: context.auth.status,
      authReason: context.auth.reason,
      id: context.user?.userId,
      username: context.user?.username,
      rol: context.user?.role,
      sessionId: context.session?.id,
      jti: context.session?.jti,
    })

    // El ejecutor anotó el statement (y la operación) sobre el propio error; el
    // formateo se difiere hasta este único punto de reporte. El statement viaja
    // como contexto (truncado) porque es el SQL que falló; las credenciales y los
    // valores de parámetros nunca entran al error ni al contexto.
    const annotation = getDatabaseErrorAnnotation(err)

    if (annotation) {
      scope.setContext(SENTRY_DATABASE_OPERATION_CONTEXT, {
        operation: annotation.operation,
        statement: truncateStatementForSentry(annotation.statement),
      })
    }

    if (err instanceof TechnicalError) scope.setExtra('descripcion', err.detail)

    // Se reporta la instancia cruda del error, sin objeto proxy intermedio.
    Sentry.captureException(err)
  })
}

function sanitizeRequestBody(body: Record<string, unknown>) {
  const sanitized = { ...body }
  delete sanitized.password
  delete sanitized.token
  return sanitized
}
