import { type Histogram, metrics } from '@opentelemetry/api'

// Mismo scope que el tracer: las dos señales quedan agrupadas bajo el mismo ámbito.
const METER_NAME = 'quality-tools-api'

/**
 * Histograma de duración de las operaciones de negocio instrumentadas con
 * `@traceOperation`. Los nombres y atributos son los mismos del SDK de observabilidad
 * en C#: así el dashboard de operaciones grafica ambos servicios sin cambios.
 */
export const OPERATION_DURATION_INSTRUMENT = 'core.operation.duration'

/**
 * Cortes en segundos. Son los del SDK en C#: sin vista propia el instrumento hereda los
 * cortes por defecto, pensados en milisegundos, que colapsan el tráfico en un bucket.
 */
export const OPERATION_DURATION_BOUNDARIES_SECONDS = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.2, 0.25, 0.4, 0.5, 0.75, 1, 2, 2.5, 4, 5, 7.5, 10, 30,
] as const

/** Resultado de la operación: el mismo vocabulario del SDK en C#. */
export type OperationStatus = 'ok' | 'error' | 'cancelled'

let histogram: Histogram | undefined

/**
 * Registra la duración de una operación. La telemetría es best-effort: si el medidor no
 * está disponible o el registro falla, la operación sigue y su resultado no cambia.
 */
export function recordOperationDuration(operation: string, className: string, durationSeconds: number, status: OperationStatus): void {
  try {
    resolveHistogram()?.record(durationSeconds, { operation, class: className, status })
  } catch {
    // Un fallo de instrumentación nunca altera el resultado de negocio.
  }
}

/**
 * Clasifica el fallo de una operación: una cancelación no es un error de negocio.
 * En Node la cancelación llega como `AbortError` o con el código `ABORT_ERR`, que es el
 * equivalente de `OperationCanceledException` en .NET.
 */
export function operationStatusFor(error: unknown): OperationStatus {
  return isCancellation(error) ? 'cancelled' : 'error'
}

function isCancellation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false

  const candidate = error as { name?: unknown; code?: unknown }
  return candidate.name === 'AbortError' || candidate.code === 'ABORT_ERR'
}

function resolveHistogram(): Histogram | undefined {
  histogram ??= metrics.getMeter(METER_NAME).createHistogram(OPERATION_DURATION_INSTRUMENT, {
    unit: 's',
    description: 'Duración de las operaciones de negocio instrumentadas.',
  })

  return histogram
}
