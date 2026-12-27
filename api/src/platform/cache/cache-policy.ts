/** Estrategias de llenado/consistencia de la caché (fuente de verdad y flujo de escritura). */
export const CachePopulationStrategy = {
  /** La app revisa caché, en miss consulta la BD y repuebla. La escritura va a BD y se invalida. */
  CACHE_ASIDE: 'cache_aside',
  /** La caché/librería resuelve el miss contra la BD de forma transparente. */
  READ_THROUGH: 'read_through',
  /** Toda escritura actualiza caché y BD en la misma operación síncrona. */
  WRITE_THROUGH: 'write_through',
  /** La escritura va primero a caché y se persiste en BD de forma asíncrona. */
  WRITE_BEHIND: 'write_behind',
  /** La escritura va solo a BD; la caché no se toca. */
  WRITE_AROUND: 'write_around',
  /** La caché refresca proactivamente antes de expirar. */
  REFRESH_AHEAD: 'refresh_ahead',
} as const

export type CachePopulationStrategy = (typeof CachePopulationStrategy)[keyof typeof CachePopulationStrategy]

/** Modo de fallo del caché: abrir (degradar) o cerrar (propagar). */
export const CacheFailureMode = {
  FAIL_OPEN: 'fail_open',
  FAIL_CLOSED: 'fail_closed',
} as const

export type CacheFailureMode = (typeof CacheFailureMode)[keyof typeof CacheFailureMode]

export interface CacheTimeoutPolicy {
  /** Tiempo máximo de espera para lecturas; `0`/ausente = sin timeout. */
  readMs?: number
  /** Tiempo máximo de espera para escrituras; `0`/ausente = sin timeout. */
  writeMs?: number
}

export interface CacheCircuitBreakerPolicy {
  /** Fallos consecutivos antes de abrir el circuito. */
  failureThreshold: number
  /** Tiempo que el circuito permanece abierto (ms) antes de volver a intentar. */
  openDurationMs: number
}

/**
 * Política declarativa del caché. Reúne los tres ejes: población, modo de fallo
 * y resiliencia (timeout/breaker). Se construye en un solo punto; los adaptadores
 * no deben tomar decisiones ad-hoc de fallo o latencia.
 */
export interface CachePolicy {
  population: CachePopulationStrategy
  failureMode: CacheFailureMode
  timeout?: CacheTimeoutPolicy
  circuitBreaker?: CacheCircuitBreakerPolicy
}

/** Política por defecto para consumidores advisory (degrada ante fallo). */
export const FAIL_OPEN_CACHE_POLICY: CachePolicy = {
  population: CachePopulationStrategy.CACHE_ASIDE,
  failureMode: CacheFailureMode.FAIL_OPEN,
}

/** Política por defecto para consumidores de autoridad (propaga ante fallo). */
export const FAIL_CLOSED_CACHE_POLICY: CachePolicy = {
  population: CachePopulationStrategy.CACHE_ASIDE,
  failureMode: CacheFailureMode.FAIL_CLOSED,
}
