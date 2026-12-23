import { InvalidCredentialsException } from '@auth/domain/exceptions/invalid-credentials.exception'
import { DatabaseRequestErrorException } from '@platform/exceptions/store/database-request-error.exception'
import type { MSSQLConnection } from '@platform/store/mssql/mssql-connection'
import { MssqlQueryGateway } from '@platform/store/mssql/mssql-query-gateway.adapter'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import type { StoreCredentials, StoreUserSchema } from '@shared/domain/store'
import sql from 'mssql'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const credentials: StoreUserSchema = { host: 'host', database: 'database', user: 'user', password: 'password' }
const store: StoreCredentials = { credentials, origin: CredentialOrigin.Application }
const VALOR_PARAMETRO_SENSIBLE = 424242
const request = { input: vi.fn(), query: vi.fn(), execute: vi.fn() }
const pool = { request: vi.fn(() => request) }
const connect = vi.fn()
const connection: MSSQLConnection = { connect }

describe('MssqlQueryGateway', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    connect.mockResolvedValue(pool)
    request.input.mockReturnValue(request)
  })

  it('debería traducir los parámetros neutrales y devolver el resultado mapeado de query', async () => {
    const rawResult = { recordset: [{ id: 1 }], recordsets: [[{ id: 1 }]], rowsAffected: [1], output: {} }
    request.query.mockResolvedValue(rawResult)
    const gateway = new MssqlQueryGateway(connection)

    const result = await gateway.query({
      store,
      statement: 'SELECT @id, @name',
      parameters: [
        { name: 'id', type: { kind: 'integer' }, value: 1 },
        { name: 'name', type: { kind: 'varchar', length: 64 }, value: 'objeto' },
      ],
    })

    expect(result).toEqual({ rows: [{ id: 1 }], recordsets: [[{ id: 1 }]], rowsAffected: [1] })
    expect(connect).toHaveBeenCalledWith(store)
    expect(request.input).toHaveBeenNthCalledWith(1, 'id', sql.Int, 1)
    expect(request.input).toHaveBeenNthCalledWith(2, 'name', sql.VarChar(64), 'objeto')
    expect(request.query).toHaveBeenCalledWith('SELECT @id, @name')
  })

  it('debería devolver el resultado de un stored procedure de lectura', async () => {
    const rawResult = { recordset: [{ id: 2 }], recordsets: [[{ id: 2 }]], rowsAffected: [1], output: {}, returnValue: 0 }
    request.execute.mockResolvedValue(rawResult)
    const gateway = new MssqlQueryGateway(connection)

    const result = await gateway.queryStoredProcedure({
      store,
      procedure: 'dbo.Procedimiento',
      parameters: [{ name: 'id', type: { kind: 'integer' }, value: 2 }],
    })

    expect(result).toEqual({ rows: [{ id: 2 }], recordsets: [[{ id: 2 }]], rowsAffected: [1] })
    expect(request.input).toHaveBeenCalledWith('id', sql.Int, 2)
    expect(request.execute).toHaveBeenCalledWith('dbo.Procedimiento')
  })

  it('debería traducir un error de query de MSSQL a DatabaseRequestErrorException', async () => {
    const original = Object.assign(new sql.RequestError('consulta rechazada', 'EREQUEST'), { number: 208 })
    request.query.mockRejectedValue(original)
    const gateway = new MssqlQueryGateway(connection)

    const operation = gateway.query({ store, statement: 'SELECT 1' })

    await expect(operation).rejects.toBeInstanceOf(DatabaseRequestErrorException)
    await expect(operation).rejects.toMatchObject({ type: 'DatabaseRequestErrorException', errorCode: 5002 })
  })

  it('debería traducir un error de stored procedure de lectura a DatabaseRequestErrorException', async () => {
    const original = Object.assign(new sql.RequestError('procedimiento rechazado', 'EREQUEST'), { number: 208 })
    request.execute.mockRejectedValue(original)
    const gateway = new MssqlQueryGateway(connection)

    const operation = gateway.queryStoredProcedure({ store, procedure: 'dbo.Procedimiento' })

    await expect(operation).rejects.toBeInstanceOf(DatabaseRequestErrorException)
  })

  it('debería propagar crudo un error desconocido de una operación de base de datos', async () => {
    const original = new Error('fallo desconocido')
    request.query.mockRejectedValue(original)
    const gateway = new MssqlQueryGateway(connection)

    const operation = gateway.query({ store, statement: 'SELECT 1' })

    await expect(operation).rejects.toBe(original)
  })

  it('debería propagar InvalidCredentialsException sin envolverla', async () => {
    const original = new InvalidCredentialsException('Credenciales rechazadas.')
    connect.mockRejectedValue(original)
    const gateway = new MssqlQueryGateway(connection)

    const operation = gateway.query({ store, statement: 'SELECT 1' })

    await expect(operation).rejects.toBe(original)
  })

  it('debería anotar el statement y la operación sobre el error traducido', async () => {
    const original = new sql.RequestError('consulta rechazada', 'EREQUEST')
    request.query.mockRejectedValue(original)
    const gateway = new MssqlQueryGateway(connection)

    await expect(gateway.query({ store, statement: 'SELECT 1' })).rejects.toMatchObject({
      operation: 'query',
      statement: 'SELECT 1',
    })
  })

  it('debería anotar la operación query sobre el error traducido de un stored procedure de lectura', async () => {
    const original = new sql.RequestError('procedimiento rechazado', 'EREQUEST')
    request.execute.mockRejectedValue(original)
    const gateway = new MssqlQueryGateway(connection)

    await expect(gateway.queryStoredProcedure({ store, procedure: 'dbo.Procedimiento' })).rejects.toMatchObject({
      operation: 'query',
      statement: 'dbo.Procedimiento',
    })
  })

  it('debería anotar solo operación y statement, sin copiar credenciales ni parámetros', async () => {
    const original = new sql.RequestError('consulta rechazada', 'EREQUEST')
    request.query.mockRejectedValue(original)
    const gateway = new MssqlQueryGateway(connection)

    const error = (await gateway
      .query({
        store,
        statement: 'SELECT * FROM sys.objects WHERE object_id = @id',
        parameters: [{ name: 'id', type: { kind: 'integer' }, value: VALOR_PARAMETRO_SENSIBLE }],
      })
      .catch(caught => caught)) as Error & { operation?: string; statement?: string }

    expect(error).toMatchObject({
      operation: 'query',
      statement: 'SELECT * FROM sys.objects WHERE object_id = @id',
    })
    // la anotación nunca copia el comando completo: credenciales y parámetros quedan fuera del error
    expect(error).not.toHaveProperty('credentials')
    expect(error).not.toHaveProperty('password')
    expect(JSON.stringify(error)).not.toContain(String(VALOR_PARAMETRO_SENSIBLE))
  })
})
