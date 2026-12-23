import { BusinessError } from '@platform/exceptions/business-error'

export class UnauthorizedException extends BusinessError {
  readonly type = 'UnauthorizedException'
  static readonly title = 'Acceso denegado'
  readonly detail: string
  static readonly metadata = { errorCode: 1004 }

  constructor(detail = 'No tienes los permisos necesarios para acceder a este recurso. Por favor, inicia sesión para continuar.') {
    super('[auth] Acceso denegado por falta de autorización')
    this.detail = detail
  }
}
