import { BusinessError } from '@platform/exceptions/business-error'

export class ProdDatabaseLoginFailedException extends BusinessError {
  readonly type = 'ProdDatabaseLoginFailedException'
  static readonly title = 'Error de conexión con la base de datos de producción'
  static readonly metadata = { errorCode: 3003 }
  readonly detail: string

  constructor(code: string, message: string) {
    super(`[sysobject] Error de inicio de sesión en el servidor de producción: ${code} - ${message}`)
    this.detail = `No se pudo iniciar sesión en el servidor de producción con las credenciales configuradas: ${code} - ${message}`
  }
}
