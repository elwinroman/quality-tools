import { TechnicalError } from '@platform/exceptions/technical-error'

export class DatabaseConnectionErrorException extends TechnicalError {
  readonly type = 'DatabaseConnectionErrorException'
  static readonly title = 'Error de conexión a base de datos'
  readonly detail: string
  static readonly metadata = { errorCode: 5000 }

  constructor(
    readonly code: string,
    readonly driverMessage: string,
    cause?: Error,
  ) {
    super(`[db] Error de conexión: ${code} - ${driverMessage}`, cause)
    this.detail = `Hubo un error relacionado con la conexión y el pool de conexiones. ${code} - ${driverMessage}`
  }
}
