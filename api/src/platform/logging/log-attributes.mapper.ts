import { getRequestContext, type RequestContext } from '@platform/context'
import { Context } from '@platform/logging/logger.port'

/**
 * Une el contexto tecnico de la request con el contexto puntual del evento.
 * Esto evita pasar correlationId/source/auth/user/session manualmente en cada log.
 */
export function buildLogContext(context?: Context): Context {
  return {
    ...mapRequestContext(getRequestContext()),
    ...context,
  }
}

/**
 * Contexto de la request organizado por namespaces: HTTP segun la convencion semantica
 * de OpenTelemetry y los campos propios bajo `app.`. `flattenLogAttributes` lo aplana
 * a claves con punto (`http.request.method`, `app.auth.status`, ...).
 */
function mapRequestContext(requestContext?: RequestContext): Context {
  if (!requestContext) return {}

  const { correlationId, source, auth, user, session } = requestContext
  const [path, ...queryParts] = (source?.url ?? '').split('?')
  const query = queryParts.join('?') || undefined

  return {
    app: {
      correlation_id: correlationId,
      auth,
      user: user && { id: user.userId, name: user.username, role: user.role },
      session: session && {
        id: session.id,
        jti: session.jti,
        type: session.type,
        expiration_seconds: session.expirationCountdown,
      },
    },
    http: source && { request: { method: source.method } },
    url: source?.url && { path, query },
    user_agent: source && { original: source.userAgent },
    client: source && { address: source.ip },
  }
}

export type LogAttributeValue = string | number | boolean
export type LogAttributes = Record<string, LogAttributeValue>

/**
 * OpenTelemetry/Loki trabajan mejor con atributos primitivos.
 * Este mapper convierte objetos anidados en atributos planos, sin convertirlos en labels.
 */
export function flattenLogAttributes(input: Context): LogAttributes {
  return flattenObject(input)
}

function flattenObject(input: unknown, prefix = ''): LogAttributes {
  if (!isRecord(input)) return {}

  return Object.entries(input).reduce<LogAttributes>((attributes, [key, value]) => {
    const attributeKey = prefix ? `${prefix}.${key}` : key

    if (value === undefined) return attributes

    // Error se expone con los nombres semanticos de excepcion de OpenTelemetry.
    if (value instanceof Error) {
      attributes['exception.type'] = value.name
      attributes['exception.message'] = value.message
      if (value.stack) attributes['exception.stacktrace'] = value.stack
      return attributes
    }

    if (value instanceof Date) {
      attributes[attributeKey] = value.toISOString()
      return attributes
    }

    // Arrays se guardan como JSON string para mantener el atributo como valor primitivo.
    if (Array.isArray(value)) {
      attributes[attributeKey] = JSON.stringify(value)
      return attributes
    }

    if (isRecord(value)) {
      return {
        ...attributes,
        ...flattenObject(value, attributeKey),
      }
    }

    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      attributes[attributeKey] = value
    } else {
      attributes[attributeKey] = String(value)
    }
    return attributes
  }, {})
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
