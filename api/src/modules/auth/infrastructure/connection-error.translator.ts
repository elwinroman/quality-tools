import { InvalidCredentialsException } from '@auth/domain/exceptions/invalid-credentials.exception'
import type { ConnectionErrorTranslator } from '@core/store/schemas/connection-error-translator'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import sql from 'mssql'

/**
 * Traductor de errores de conexión de auth.
 *
 * Cuando las credenciales del usuario fallan el login SQL (ELOGIN/ESOCKET), el error
 * técnico se clasifica como credenciales inválidas (negocio). El resto se propaga intacto
 * para que el middleware global lo trate como técnico.
 */
export const authConnectionErrorTranslator: ConnectionErrorTranslator = {
  translate(error, { origin, code }) {
    if (error instanceof sql.ConnectionError && origin === CredentialOrigin.User) {
      let msgReason = ''
      if (code === 'ESOCKET') msgReason = 'No se encontró el servidor.'
      else if (code === 'ELOGIN') msgReason = 'Verifique sus credenciales.'

      return new InvalidCredentialsException(msgReason)
    }

    return error
  },
}
