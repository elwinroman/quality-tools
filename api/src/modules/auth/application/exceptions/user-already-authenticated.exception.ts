import { BusinessError } from '@platform/exceptions/business-error'

export class UserAlreadyAuthenticatedException extends BusinessError {
  readonly type = 'UserAlreadyAuthenticatedException'
  static readonly title = 'Sesión ya iniciada'
  readonly detail = 'Ya tienes una sesión activa. Cierra la sesión actual antes de iniciar una nueva.'
  static readonly metadata = { errorCode: 2001 }

  constructor() {
    super('[auth] Usuario ya autenticado')
  }
}
