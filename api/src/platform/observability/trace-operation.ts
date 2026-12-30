import { tracer } from '@platform/observability/tracer-instance'

import { type OperationStatus, operationStatusFor, recordOperationDuration } from './opentelemetry/operation-metrics'

const INSTRUMENTED = Symbol('traceOperation.instrumented')
const SKIPPED_METHODS = new Set(['constructor'])

export interface TraceOperationOptions {
  /** Nombre explícito de la operación; si no, `Clase.método`. */
  name?: string
  /**
   * Solo instrumenta estos métodos (allowlist). Preferirlo cuando hay pocos métodos
   * públicos y muchos helpers privados.
   */
  include?: string[]
  /**
   * Omite estos métodos de la instrumentación (denylist). Preferirlo cuando hay pocos
   * helpers privados. Si se define `include`, `exclude` se ignora.
   */
  exclude?: string[]
}

/**
 * Decorador de clase que instrumenta todos los métodos públicos con un span,
 * al estilo `@trace_operation` del SDK Python y `[TraceOperation]` del .NET.
 *
 * El nombre del span es `Clase.método`, o el prefijo explícito indicado. Envuelve
 * los métodos al definir la clase, así el composition root no necesita cableado.
 *
 * En TypeScript `private` se borra en runtime, así que los helpers privados no se
 * distinguen solos: se excluyen explícitamente con `exclude`, o se delimita lo que
 * sí se instrumenta con `include` (lo más corto según el caso).
 */
export function traceOperation(options: TraceOperationOptions = {}): ClassDecorator {
  return target => {
    if ((target as { [INSTRUMENTED]?: boolean })[INSTRUMENTED]) return

    const { name, include, exclude } = options
    const included = include ? new Set(include) : undefined
    const excluded = new Set(exclude ?? [])
    const shouldSkip = included ? (key: string) => !included.has(key) : (key: string) => excluded.has(key)

    const componentName = name ?? target.name
    const prototype = target.prototype as Record<string, unknown>

    for (const key of Object.getOwnPropertyNames(prototype)) {
      if (SKIPPED_METHODS.has(key) || shouldSkip(key)) continue

      const descriptor = Object.getOwnPropertyDescriptor(prototype, key)
      if (!descriptor || typeof descriptor.value !== 'function') continue

      const original = descriptor.value as (this: unknown, ...args: unknown[]) => unknown
      descriptor.value = function (this: unknown, ...args: unknown[]) {
        const operation = `${componentName}.${key}`
        const startedAt = process.hrtime.bigint()
        const measure = (status: OperationStatus) =>
          recordOperationDuration(operation, target.name, Number(process.hrtime.bigint() - startedAt) / 1e9, status)

        try {
          const result = tracer.trace(operation, () => original.apply(this, args))

          // La duración de una promesa se mide al asentarse, no al devolverla.
          if (isThenable(result)) {
            return result.then(
              value => {
                measure('ok')
                return value
              },
              error => {
                measure(operationStatusFor(error))
                throw error
              },
            )
          }

          measure('ok')
          return result
        } catch (error) {
          measure(operationStatusFor(error))
          throw error
        }
      }
      Object.defineProperty(prototype, key, descriptor)
    }

    Object.defineProperty(target, INSTRUMENTED, { value: true })
  }
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return false

  return typeof (value as { then?: unknown }).then === 'function'
}
