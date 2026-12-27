import { BusinessError } from '@platform/exceptions/business-error'

export type QueryStoreRangeReason = 'invalid_range' | 'untrusted_options'

export class QueryStoreRangeException extends BusinessError {
  readonly type = 'QueryStoreRangeException'
  static readonly title = 'Rango de consulta inválido'
  readonly detail = 'El rango UTC solicitado no es válido: debe ser finito, creciente y provenir de opciones confiables de Query Store.'
  static readonly metadata = { errorCode: 6002 }

  constructor(readonly reason: QueryStoreRangeReason) {
    super(`[sql-diagnostics] Rango de consulta inválido: ${reason}`)
  }
}
