/**
 * Severidad de log del error.
 */
export type LogLevel = 'error' | 'warn' | 'info' | 'debug'

/**
 * Metadata propia del error, independiente del transporte.
 * @property errorCode - Código único de negocio para identificación en el cliente.
 * @property logLevel - Severidad de log sugerida (observabilidad, no HTTP).
 */
export interface ErrorMetadata {
  errorCode: number
  logLevel?: LogLevel
}

/**
 * Tipo para clases que extienden BaseError con propiedades estáticas.
 */
export interface BaseErrorClass {
  readonly metadata: ErrorMetadata
  readonly title: string
  new (...args: unknown[]): BaseError
}

/**
 * Clase base abstracta para todos los errores de la aplicación.
 *
 * Un error es AUTO-CONTENIDO en lo que respecta al dominio: `type`, `title`,
 * `detail`, `errorCode` y `logLevel`. NO conoce el transporte: el status HTTP
 * lo resuelve el adaptador de entrada a través de un mapper (ver
 * `core/middlewares/error-to-http.mapper`).
 *
 * `metadata` debe ser una propiedad ESTÁTICA en las clases hijas.
 *
 * @example
 * ```typescript
 * export class MyException extends BusinessError {
 *   static readonly metadata = { errorCode: 1000 }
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
export abstract class BaseError extends Error {
  /**
   * Metadata estático - debe ser definido en cada clase hija.
   */
  static readonly metadata: ErrorMetadata

  /**
   * Título estático - debe ser definido en cada clase hija.
   */
  static readonly title: string

  /**
   * Identificador técnico del error.
   * Se usa en logs, Sentry, y respuesta API.
   * Convencionalmente es el nombre de la clase.
   */
  abstract readonly type: string

  /**
   * Descripción detallada del problema, orientada al usuario/UI.
   * Puede incluir contexto específico de la operación.
   */
  abstract readonly detail: string

  /**
   * Error original que causó este error (para encadenamiento).
   */
  readonly cause?: Error

  constructor(message: string, cause?: Error) {
    super(message)
    this.name = this.constructor.name
    this.cause = cause

    // Mantiene el stack trace correcto en V8 (Node.js)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor)
    }
  }

  /** Código de error único (lee de la propiedad estática de la clase) */
  get errorCode(): number {
    return (this.constructor as typeof BaseError).metadata.errorCode
  }

  /** Acceso a metadata completo desde instancia */
  get metadata(): ErrorMetadata {
    return (this.constructor as typeof BaseError).metadata
  }

  /** Título del error (lee de la propiedad estática de la clase) */
  get title(): string {
    return (this.constructor as typeof BaseError).title
  }
}
