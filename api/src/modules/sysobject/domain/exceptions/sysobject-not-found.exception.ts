import { BusinessError } from '@platform/exceptions/business-error'

export class SysObjectNotFoundException extends BusinessError {
  readonly type = 'SysObjectNotFoundException'
  static readonly title = 'Objeto no encontrado'
  readonly detail: string
  static readonly metadata = { errorCode: 3000 }

  constructor(identifier: number | string) {
    super(`[sysobject] Objeto SQL no encontrado: ${identifier}`)
    this.detail = `No se ha encontrado el objeto sql: ${identifier}.`
  }
}
