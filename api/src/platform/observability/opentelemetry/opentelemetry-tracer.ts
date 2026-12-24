import { type Exception, type Span, SpanStatusCode, trace as otelTrace } from '@opentelemetry/api'
import { BusinessError, TechnicalError } from '@platform/exceptions'
import { Tracer } from '@platform/observability/tracer.port'

// Nombre de scope de la instrumentación manual. Es una constante y no se lee de la
// configuración, para no acoplar el decorador (y con él las clases de aplicación) a
// `@/config/enviroment`.
const TRACER_NAME = 'quality-tools-api'

/**
 * Adapter OTel del puerto Tracer.
 * Usa el tracer global configurado por NodeSDK; por eso los spans quedan anidados
 * bajo el contexto activo (por ejemplo, el span HTTP de la petición).
 *
 * Conserva el tipo de retorno de la operación: un método síncrono sigue devolviendo
 * su valor y una promesa sigue siendo una promesa. La telemetría es best-effort: si la
 * configuración no está disponible (por ejemplo, un test que mockea el entorno) o el
 * span falla, la operación se ejecuta igual y nunca se reemplaza su resultado.
 */
export class OpenTelemetryTracer extends Tracer {
  private tracerInstance?: ReturnType<typeof otelTrace.getTracer>

  trace<T>(name: string, operation: () => T): T {
    const tracer = this.resolveTracer()
    if (!tracer) return operation()

    return tracer.startActiveSpan(name, span => {
      let result: T
      try {
        result = operation()
      } catch (error) {
        recordFailure(span, error)
        endSafely(span)
        throw error
      }

      if (isThenable(result)) {
        return settle(span, result) as unknown as T
      }

      setSuccess(span)
      endSafely(span)
      return result
    })
  }

  /**
   * Resuelve el tracer de forma diferida. El nombre del servicio se lee al trazar, no
   * al construir la instancia, para no acoplar la importación del módulo a la
   * configuración; si la lectura falla, devuelve `undefined` y se ejecuta sin tracing.
   */
  private resolveTracer(): ReturnType<typeof otelTrace.getTracer> | undefined {
    try {
      this.tracerInstance ??= otelTrace.getTracer(TRACER_NAME)
      return this.tracerInstance
    } catch {
      return undefined
    }
  }
}

function settle(span: Span, pending: PromiseLike<unknown>): Promise<unknown> {
  return Promise.resolve(pending).then(
    value => {
      setSuccess(span)
      endSafely(span)
      return value
    },
    error => {
      recordFailure(span, error)
      endSafely(span)
      throw error
    },
  )
}

function setSuccess(span: Span): void {
  try {
    span.setStatus({ code: SpanStatusCode.OK })
  } catch {
    // La telemetría no debe reemplazar el resultado de negocio.
  }
}

function recordFailure(span: Span, error: unknown): void {
  // Un error de negocio es un resultado esperado del dominio: no marca el span como
  // error ni registra excepción, para no ensuciar los traces con falsas alarmas.
  if (isExpectedError(error)) return

  try {
    span.setStatus({ code: SpanStatusCode.ERROR })
  } catch {
    // La telemetría no debe reemplazar el resultado de negocio.
  }

  const exception = mapException(error)
  if (exception !== undefined) {
    try {
      span.recordException(exception)
    } catch {
      // Ignorar fallos de la telemetría.
    }
  }
}

/**
 * Un error de negocio (BusinessError) es un resultado esperado del dominio y no se
 * reporta como incidente. Cualquier otro error (técnico o inesperado) marca el span
 * como error.
 */
function isExpectedError(error: unknown): boolean {
  return error instanceof BusinessError
}

/**
 * Devuelve una excepción sanitizada para no filtrar mensajes internos ni trazas de
 * pila al backend de telemetría. Para un TechnicalError solo viaja el `type` y el
 * `errorCode`; para un error desconocido no se registra nada (su detalle lo loguea
 * el middleware de errores de la aplicación con su propio enmascarado).
 */
function mapException(error: unknown): Exception | undefined {
  if (error instanceof TechnicalError) {
    return { name: error.type, message: String(error.errorCode) }
  }

  return undefined
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return false

  let then: unknown
  try {
    then = (value as { then?: unknown }).then
  } catch {
    return false
  }

  return typeof then === 'function'
}

function endSafely(span: Span): void {
  try {
    span.end()
  } catch {
    // El ciclo de vida del span es best-effort.
  }
}
