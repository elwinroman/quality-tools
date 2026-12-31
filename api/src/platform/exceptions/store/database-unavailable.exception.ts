import { TechnicalError } from '@platform/exceptions/technical-error'

export class DatabaseUnavailableException extends TechnicalError {
  readonly type = 'DatabaseUnavailableException'
  static readonly title = 'Base de datos no disponible'
  static readonly metadata = { errorCode: 5006 }
  readonly detail: string
  readonly publicResponse: { status: number; title: string; detail: string; reason: string }

  constructor(
    readonly database: string,
    code?: string,
    driverMessage?: string,
  ) {
    const suffix = code ? `: ${code}${driverMessage ? ` - ${driverMessage}` : ''}` : ''
    super(`[db] Base de datos no disponible (base: ${database})${suffix}`)

    this.detail = `No se pudo acceder a la base de datos '${database}'. Puede estar en restauración o se hayan perdido los permisos de acceso. Intenta cambiar a otra base de datos o reintentar más tarde.`
    this.publicResponse = {
      status: 503,
      title: 'Service Unavailable',
      detail: this.detail,
      reason: 'database_unavailable',
    }
  }
}
