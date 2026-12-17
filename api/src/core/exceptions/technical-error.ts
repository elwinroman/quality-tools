import { BaseError } from './base-error'

/**
 * Clase base abstracta para errores TÉCNICOS.
 *
 * Un error técnico es un fallo del servidor o de una dependencia (conexión a
 * base de datos, caché, encriptación, servicios externos): es un incidente que
 * el cliente no puede corregir.
 *
 * Se enmascara ante el cliente como SafeInternalServerErrorException (500)
 * para no filtrar detalles internos, y se loguea como `error`.
 *
 * @example
 * ```typescript
 * export class DatabaseConnectionErrorException extends TechnicalError {
 *   static readonly metadata = { status: 500, errorCode: 5000 }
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
export abstract class TechnicalError extends BaseError {}
