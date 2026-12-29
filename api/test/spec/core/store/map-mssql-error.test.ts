import { DatabaseConnectionErrorException } from '@platform/exceptions/store/database-connection-error.exception'
import { DatabaseErrorMappingException } from '@platform/exceptions/store/database-error-mapping.exception'
import { DatabasePreparedStatementErrorException } from '@platform/exceptions/store/database-prepared-statement-error.exception'
import { DatabaseRequestErrorException } from '@platform/exceptions/store/database-request-error.exception'
import { DatabaseTransactionErrorException } from '@platform/exceptions/store/database-transaction-error.exception'
import { toHttpStatus } from '@platform/middlewares/error-to-http.mapper'
import { mapMSSQLError, translateMssqlError } from '@platform/store/mssql/map-mssql-error.mapper'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import sql from 'mssql'
import { describe, expect, it } from 'vitest'

/**
 * `mapMSSQLError` classifies a node-mssql error into an infrastructure
 * exception. Dispatch must be inheritance-aware, and an unmapped error must
 * still produce a usable infrastructure exception.
 */
describe('mapMSSQLError', () => {
  it('mapea sql.ConnectionError a DatabaseConnectionErrorException', () => {
    const mapped = mapMSSQLError(new sql.ConnectionError('conexion cerrada', 'ECONNCLOSED'))

    expect(mapped).toBeInstanceOf(DatabaseConnectionErrorException)
    expect(mapped.errorCode).toBe(5000)
    expect(mapped).toMatchObject({ code: 'ECONNCLOSED', driverMessage: 'conexion cerrada' })
  })

  it('mapea sql.RequestError a DatabaseRequestErrorException', () => {
    const mapped = mapMSSQLError(new sql.RequestError('request invalido', 'EREQUEST'))

    expect(mapped).toBeInstanceOf(DatabaseRequestErrorException)
    expect(mapped.errorCode).toBe(5002)
  })

  it('mapea sql.PreparedStatementError a DatabasePreparedStatementErrorException', () => {
    const mapped = mapMSSQLError(new sql.PreparedStatementError('sentencia invalida', 'ENOTPREPARED'))

    expect(mapped).toBeInstanceOf(DatabasePreparedStatementErrorException)
    expect(mapped.errorCode).toBe(5003)
  })

  it('mapea sql.TransactionError a DatabaseTransactionErrorException', () => {
    const mapped = mapMSSQLError(new sql.TransactionError('transaccion invalida', 'EABORT'))

    expect(mapped).toBeInstanceOf(DatabaseTransactionErrorException)
    expect(mapped.errorCode).toBe(5004)
  })

  it('clasifica un error de MSSQL no mapeado en DatabaseErrorMappingException', () => {
    const unmapped = new sql.MSSQLError('error mssql desconocido', 'EINJECT') as unknown as sql.RequestError

    const mapped = mapMSSQLError(unmapped)

    expect(mapped).toBeInstanceOf(DatabaseErrorMappingException)
    expect(mapped.type).toBe('DatabaseErrorMappingException')
  })

  it('resuelve el status y el errorCode sin lanzar para el error de MSSQL no mapeado', () => {
    const unmapped = new sql.MSSQLError('error mssql desconocido', 'EINJECT') as unknown as sql.RequestError

    const mapped = mapMSSQLError(unmapped)

    expect(toHttpStatus(mapped)).toBe(500)
    expect(mapped.errorCode).toBe(5005)
  })
})

describe('translateMssqlError', () => {
  it('clasifica un ConnectionError como técnico cuando no hay traductor de negocio registrado', () => {
    const translated = translateMssqlError(new sql.ConnectionError('login fallido', 'ELOGIN'), {
      origin: CredentialOrigin.User,
      code: 'ELOGIN',
    })

    expect(translated).toBeInstanceOf(DatabaseConnectionErrorException)
  })

  it('clasifica un RequestError como técnico sin context', () => {
    const translated = translateMssqlError(new sql.RequestError('consulta inválida', 'EREQUEST'))

    expect(translated).toBeInstanceOf(DatabaseRequestErrorException)
  })

  it('devuelve intacto un error que no proviene de MSSQL', () => {
    const error = new Error('fallo ajeno')

    expect(translateMssqlError(error)).toBe(error)
  })
})
