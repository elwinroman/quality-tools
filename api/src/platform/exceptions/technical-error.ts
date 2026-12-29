import { BaseError } from './base-error'

/**
 * Respuesta segura opcional de un error técnico: comunica un status HTTP con su
 * título por defecto (`about:blank`), y un `detail`/`reason` accionables, sin
 * exponer el detalle interno (que va a logs).
 */
export interface PublicTechnicalErrorResponse {
  status: number
  title: string
  detail: string
  /** Identificador estable del caso, independiente del status HTTP y de la clase interna. */
  reason?: string
}

/**
 * Clase base abstracta para errores TÉCNICOS.
 *
 * Un error técnico es un fallo del servidor o de una dependencia (conexión a
 * base de datos, caché, encriptación, servicios externos): es un incidente que
 * el cliente no puede corregir.
 *
 * Por defecto se enmascara ante el cliente con el cuerpo genérico de 500 (ver
 * `MASKED_INTERNAL_ERROR_BODY` en el mapper del adaptador de entrada) para no
 * filtrar detalles internos, y se loguea como `error`. Si el error define
 * `publicResponse`, se usa su status/título (por defecto `about:blank` con la
 * frase estándar HTTP) y su `detail`/`reason` seguros, manteniendo el detalle
 * técnico sólo en logs.
 *
 * @example
 * ```typescript
 * export class DatabaseConnectionErrorException extends TechnicalError {
 *   static readonly metadata = { errorCode: 5000 }
 *   static readonly title = 'Error de conexión a base de datos'
 *
 *   readonly type = 'DatabaseConnectionErrorException'
 *   readonly detail: string
 *
 *   constructor(code: string, message: string, cause?: Error) {
 *     super(`[db] Error de conexión: ${code} - ${message}`, cause)
 *   }
 * }
 * ```
 */
export abstract class TechnicalError extends BaseError {
  readonly publicResponse?: PublicTechnicalErrorResponse
}
