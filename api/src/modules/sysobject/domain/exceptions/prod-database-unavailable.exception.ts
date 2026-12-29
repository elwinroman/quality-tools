import { TechnicalError } from '@platform/exceptions/technical-error'

export class ProdDatabaseUnavailableException extends TechnicalError {
  readonly type = 'ProdDatabaseUnavailableException'
  static readonly title = 'Base de datos de producción no disponible'
  static readonly metadata = { errorCode: 3002 }
  readonly detail: string
  readonly publicResponse = {
    status: 503,
    title: 'Service Unavailable',
    detail: 'El servicio de producción no está disponible temporalmente. Intente nuevamente más tarde.',
    reason: 'retry_later',
  }

  constructor(host: string, database: string, user: string) {
    super(
      `[sysobject] Base de datos de producción no disponible temporalmente (servidor: ${host}, base: ${database}, usuario SQL: ${user})`,
    )
    this.detail = `La base de datos de producción '${database}' no está disponible temporalmente en '${host}' para el usuario SQL '${user}'.`
  }
}
