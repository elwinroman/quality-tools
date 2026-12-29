import { BusinessError } from '@platform/exceptions/business-error'

export class ProdDatabaseUnavailableException extends BusinessError {
  readonly type = 'ProdDatabaseUnavailableException'
  static readonly title = 'Base de datos de producción no disponible'
  static readonly metadata = { errorCode: 3002 }
  readonly detail: string

  constructor() {
    super('[sysobject] Base de datos de producción no disponible temporalmente')
    this.detail =
      'La base de datos de producción no está disponible en este momento (es posible que se esté restaurando o actualizando). Intente nuevamente más tarde.'
  }
}
