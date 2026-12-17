import { BaseError } from './base-error'

/**
 * Clase base abstracta para errores de NEGOCIO.
 *
 * Un error de negocio es aquel que el cliente, el usuario o su configuración
 * pueden corregir: validaciones, autenticación, recursos no encontrados,
 * conflictos de estado o reglas de dominio.
 *
 * La frontera HTTP expone su `status`/`errorCode` al cliente y lo loguea
 * con `metadata.logLevel ?? 'warn'`.
 *
 * @example
 * ```typescript
 * export class MyException extends BusinessError {
 *   static readonly metadata = { status: 400, errorCode: 1000 }
 *   static readonly title = 'Mi error'
 *
 *   readonly type = 'MyException'
 *   readonly detail = 'Descripción del error'
 *
 *   constructor() {
 *     super('[context] Mensaje interno para logs')
 *   }
 * }
 * ```
 */
export abstract class BusinessError extends BaseError {}
