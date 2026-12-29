import { TechnicalError } from '@platform/exceptions/technical-error'

export class ProdDatabaseLoginFailedException extends TechnicalError {
  readonly type = 'ProdDatabaseLoginFailedException'
  static readonly title = 'Error de conexión con la base de datos de producción'
  static readonly metadata = { errorCode: 3003 }
  readonly detail: string
  readonly publicResponse = {
    status: 502,
    title: 'Bad Gateway',
    detail: 'No se pudo conectar con el servicio de producción. Verifique la configuración o contacte con el administrador.',
    reason: 'contact_administrator',
  }

  constructor(code: string, message: string, host: string, database: string, user: string) {
    // El diagnóstico real (servidor, base, usuario SQL, ELOGIN) queda sólo en logs/Sentry.
    super(
      `[sysobject] Error de inicio de sesión en el servidor de producción (servidor: ${host}, base: ${database}, usuario SQL: ${user}): ${code} - ${message}`,
    )
    this.detail = `No se pudo iniciar sesión en producción (servidor: ${host}, base: ${database}, usuario SQL: ${user}): ${code} - ${message}`
  }
}
