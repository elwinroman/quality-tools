import {
  DatabaseConnectionErrorException,
  DatabaseErrorMappingException,
  DatabasePreparedStatementErrorException,
  DatabaseRequestErrorException,
  DatabaseTransactionErrorException,
} from '@platform/exceptions'
import { TechnicalError } from '@platform/exceptions/technical-error'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import sql from 'mssql'

import { type ConnectionErrorContext, translateConnectionError } from '../connection-error-translator'

/**
 * Determina si un error proviene realmente de MSSQL.
 *
 * Usa `instanceof` contra las clases de node-mssql en lugar de comprobar la presencia de
 * `code`, `message` y `name`: los errores del sistema (fs, net) también exponen `code`
 * (ENOENT, ECONNREFUSED, ...) y serían clasificados como errores de base de datos por error.
 */
export function isMSSQLError(
  err: unknown,
): err is sql.RequestError | sql.PreparedStatementError | sql.TransactionError | sql.ConnectionError {
  return (
    err instanceof sql.RequestError ||
    err instanceof sql.PreparedStatementError ||
    err instanceof sql.TransactionError ||
    err instanceof sql.ConnectionError
  )
}

/**
 * Mapea un error de MSSQL a un error de dominio específico.
 *
 * La clasificación usa `instanceof`, de modo que una subclase de cualquiera de
 * los errores conocidos sigue coincidiendo y el mapeo no depende del nombre de
 * la clase (frágil ante renombres o minificación).
 *
 * @param err - Instancia del error de MSSQL (RequestError, PreparedStatementError, TransactionError o ConnectionError).
 * @returns Una instancia de un error de dominio correspondiente.
 */
export function mapMSSQLError(
  err: sql.RequestError | sql.PreparedStatementError | sql.TransactionError | sql.ConnectionError,
): TechnicalError {
  // Se leen antes de estrechar el tipo: en el fallback TypeScript reduce la
  // unión a `never` y ya no permitiría acceder a `code`/`message`.
  const { code, message } = err

  if (err instanceof sql.ConnectionError) return new DatabaseConnectionErrorException(code, message)
  if (err instanceof sql.RequestError) return new DatabaseRequestErrorException(code, message)
  if (err instanceof sql.PreparedStatementError) return new DatabasePreparedStatementErrorException(code, message)
  if (err instanceof sql.TransactionError) return new DatabaseTransactionErrorException(code, message)

  return new DatabaseErrorMappingException(code, message, err)
}

/**
 * Traduce un error crudo de MSSQL a un error de dominio.
 *
 * Solo una conexión con credenciales del usuario (origin: User) puede ser un
 * error de negocio (login): se consulta al traductor registrado. Todo lo demás
 * —credenciales de la aplicación, o errores de query/ejecución— se clasifica
 * como error técnico. Un error que no proviene de MSSQL se devuelve intacto.
 */
export function translateMssqlError(err: unknown, context?: ConnectionErrorContext): unknown {
  if (!context) return isMSSQLError(err) ? mapMSSQLError(err) : err

  if (context.origin === CredentialOrigin.User) {
    const business = translateConnectionError(err, context)
    if (business !== null) return business
  }

  return isMSSQLError(err) ? mapMSSQLError(err) : err
}
