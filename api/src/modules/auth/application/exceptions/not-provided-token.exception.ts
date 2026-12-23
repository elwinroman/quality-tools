import { BusinessError } from '@platform/exceptions/business-error'

export class NotProvidedTokenException extends BusinessError {
  readonly type = 'NotProvidedTokenException'
  static readonly title = 'Token de autenticación requerido'
  readonly detail: string
  static readonly metadata = { errorCode: 2004 }

  constructor(tokenType: string) {
    super(`[auth] Token no proporcionado: ${tokenType}`)
    this.detail = `Debes proporcionar el '${tokenType}' para acceder a este recurso.`
  }
}
