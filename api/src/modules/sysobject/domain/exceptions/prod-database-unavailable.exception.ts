import { TechnicalError } from '@platform/exceptions/technical-error'

export class ProdDatabaseUnavailableException extends TechnicalError {
  readonly type = 'ProdDatabaseUnavailableException'
  static readonly title = 'Base de datos de producción no disponible'
  static readonly metadata = { errorCode: 3002 }
  readonly detail =
    'La base de datos de producción no está disponible en este momento (es posible que se esté restaurando o actualizando). Intente nuevamente más tarde.'
  readonly publicResponse = {
    status: 503,
    title: 'Service Unavailable',
    detail: 'El servicio de producción no está disponible temporalmente. Intente nuevamente más tarde.',
    reason: 'retry_later',
  }

  constructor() {
    super('[sysobject] Base de datos de producción no disponible temporalmente')
  }
}
