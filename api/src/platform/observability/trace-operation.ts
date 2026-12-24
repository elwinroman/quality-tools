import { tracer } from '@platform/observability/tracer-instance'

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
        return tracer.trace(`${componentName}.${key}`, () => original.apply(this, args))
      }
      Object.defineProperty(prototype, key, descriptor)
    }

    Object.defineProperty(target, INSTRUMENTED, { value: true })
  }
}
