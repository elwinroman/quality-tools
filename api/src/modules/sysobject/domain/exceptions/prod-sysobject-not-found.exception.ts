import { BusinessError } from '@platform/exceptions/business-error'

export class ProdSysObjectNotFoundException extends BusinessError {
  readonly type = 'ProdSysObjectNotFoundException'
  static readonly title = 'Objeto no encontrado'
  readonly detail: string
  static readonly metadata = { errorCode: 3001 }

  constructor(name: string, schema: string) {
    super(`[sysobject] Objeto no encontrado en preprod: [${schema}].[${name}]`)
    this.detail = `No se ha encontrado el objeto \`[${schema}].[${name}]\` en producción.`
  }
}
