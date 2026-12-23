import { InvalidCredentialsException } from '@auth/domain/exceptions/invalid-credentials.exception'
import type { ConnectionErrorTranslator } from '@platform/store/connection-error-translator'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import sql from 'mssql'

/**
 * Traductor de errores de conexión de auth.
 *
 * Solo las credenciales del usuario (no las de la aplicación) con un fallo de
 * login SQL (ELOGIN/ESOCKET) son un error de negocio: se clasifican como
 * credenciales inválidas. Todo lo demás devuelve `null` para que se trate como
 * error técnico.
 */
export const authConnectionErrorTranslator: ConnectionErrorTranslator = {
  translate(error, { origin, code }) {
    if (origin !== CredentialOrigin.User || !(error instanceof sql.ConnectionError)) return null

    let msgReason = ''
    if (code === 'ESOCKET') msgReason = 'No se encontró el servidor.'
    else if (code === 'ELOGIN') msgReason = 'Verifique sus credenciales.'

    return new InvalidCredentialsException(msgReason)
  },
}
