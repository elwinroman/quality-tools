import { BusinessError } from '@platform/exceptions/business-error'

export class InvalidCredentialsException extends BusinessError {
  readonly type = 'InvalidCredentialsException'
  static readonly title = 'Autenticación fallida'
  readonly detail: string
  static readonly metadata = { errorCode: 2000 }

  constructor(msgReason: string) {
    super('[auth] Credenciales inválidas')
    this.detail = `No se pudo establecer conexión con el servidor. ${msgReason}`
  }
}
