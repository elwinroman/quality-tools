import { DatabaseRequestErrorException } from '@platform/exceptions/store/database-request-error.exception'
import { DatabaseTransactionErrorException } from '@platform/exceptions/store/database-transaction-error.exception'
import { MssqlCommandGateway } from '@platform/store/mssql/mssql-command-gateway.adapter'
import type { MSSQLConnection } from '@platform/store/mssql/mssql-connection'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import type { StoreCredentials, StoreUserSchema } from '@shared/domain/store'
import sql from 'mssql'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { transactionControl } = vi.hoisted(() => ({
  transactionControl: {
    constructTransaction: vi.fn(),
    constructRequest: vi.fn(),
    begin: vi.fn(),
    commit: vi.fn(),
    rollback: vi.fn(),
    request: { input: vi.fn(), query: vi.fn(), execute: vi.fn() },
  },
}))

vi.mock('@platform/observability/infrastructure/logging/logger-instance', () => ({
  logger: { error: vi.fn() },
}))

vi.mock('mssql', async importOriginal => {
  const actual = await importOriginal<typeof import('mssql')>()
  const interop = actual as typeof actual & { default?: Record<string, unknown> }
  const actualExports = (interop.default ?? actual) as unknown as Record<string, unknown>

  class TransactionMock {
    begin = transactionControl.begin
    commit = transactionControl.commit
    rollback = transactionControl.rollback

    constructor(pool: unknown) {
      transactionControl.constructTransaction(pool)
    }
  }

  const RequestMock = vi.fn((transaction: unknown) => {
    transactionControl.constructRequest(transaction)
    return transactionControl.request
  })

  return {
    ...actual,
    default: { ...actualExports, Transaction: TransactionMock, Request: RequestMock },
    Transaction: TransactionMock,
    Request: RequestMock,
  }
})

const credentials: StoreUserSchema = { host: 'host', database: 'database', user: 'user', password: 'password' }
const store: StoreCredentials = { credentials, origin: CredentialOrigin.Application }
const request = { input: vi.fn(), query: vi.fn(), execute: vi.fn() }
const pool = { request: vi.fn(() => request) }
const connect = vi.fn()
const connection: MSSQLConnection = { connect }

function expectCallOrder(...callOrder: number[]): void {
  expect(callOrder).toEqual([...callOrder].sort((left, right) => left - right))
}

describe('MssqlCommandGateway', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    connect.mockResolvedValue(pool)
    request.input.mockReturnValue(request)
    transactionControl.request.input.mockReturnValue(transactionControl.request)
    transactionControl.begin.mockResolvedValue(undefined)
    transactionControl.commit.mockResolvedValue(undefined)
    transactionControl.rollback.mockResolvedValue(undefined)
  })

  it('debería ejecutar una escritura suelta y devolver las filas afectadas', async () => {
    const rawResult = { recordset: [], recordsets: [], rowsAffected: [1], output: {} }
    request.query.mockResolvedValue(rawResult)
    const gateway = new MssqlCommandGateway(connection)

    const result = await gateway.execute({ store, statement: 'INSERT INTO dbo.LogBusqueda DEFAULT VALUES' })

    expect(result).toEqual({ rows: [], recordsets: [], rowsAffected: [1] })
    expect(request.query).toHaveBeenCalledWith('INSERT INTO dbo.LogBusqueda DEFAULT VALUES')
  })

  it('debería traducir un error de una escritura suelta a DatabaseRequestErrorException', async () => {
    const original = Object.assign(new sql.RequestError('escritura rechazada', 'EREQUEST'), { number: 208 })
    request.query.mockRejectedValue(original)
    const gateway = new MssqlCommandGateway(connection)

    const operation = gateway.execute({ store, statement: 'INSERT INTO dbo.LogBusqueda DEFAULT VALUES' })

    await expect(operation).rejects.toBeInstanceOf(DatabaseRequestErrorException)
  })

  it('debería anotar la operación execute sobre el error traducido de una escritura', async () => {
    const original = new sql.RequestError('escritura rechazada', 'EREQUEST')
    request.query.mockRejectedValue(original)
    const gateway = new MssqlCommandGateway(connection)

    await expect(gateway.execute({ store, statement: 'INSERT INTO dbo.LogBusqueda DEFAULT VALUES' })).rejects.toMatchObject({
      operation: 'execute',
      statement: 'INSERT INTO dbo.LogBusqueda DEFAULT VALUES',
    })
  })

  it('debería anotar el statement en una escritura transaccional que falla', async () => {
    const original = new sql.RequestError('trabajo rechazado', 'EREQUEST')
    transactionControl.request.query.mockRejectedValue(original)
    const gateway = new MssqlCommandGateway(connection)

    await expect(
      gateway.runInTransaction(store, ctx => ctx.execute({ statement: 'INSERT INTO dbo.LogBusqueda DEFAULT VALUES' })),
    ).rejects.toMatchObject({ operation: 'execute', statement: 'INSERT INTO dbo.LogBusqueda DEFAULT VALUES' })
  })

  it('debería respetar connect, construcción, begin, escritura y commit en ese orden', async () => {
    const rawResult = { recordset: [{ id: 3 }], recordsets: [[{ id: 3 }]], rowsAffected: [1], output: {} }
    transactionControl.request.query.mockResolvedValue(rawResult)
    const gateway = new MssqlCommandGateway(connection)

    const result = await gateway.runInTransaction(store, ctx =>
      ctx.execute({ statement: 'SELECT @id', parameters: [{ name: 'id', type: { kind: 'integer' }, value: 3 }] }),
    )

    expect(result).toEqual({ rows: [{ id: 3 }], recordsets: [[{ id: 3 }]], rowsAffected: [1] })
    expect(transactionControl.request.input).toHaveBeenCalledWith('id', sql.Int, 3)
    expect(transactionControl.rollback).not.toHaveBeenCalled()
    expectCallOrder(
      connect.mock.invocationCallOrder[0],
      transactionControl.constructTransaction.mock.invocationCallOrder[0],
      transactionControl.begin.mock.invocationCallOrder[0],
      transactionControl.constructRequest.mock.invocationCallOrder[0],
      transactionControl.request.query.mock.invocationCallOrder[0],
      transactionControl.commit.mock.invocationCallOrder[0],
    )
  })

  it('debería hacer rollback ante un fallo de begin, sin ejecutar trabajo ni commit, y traducir a DatabaseTransactionErrorException', async () => {
    const original = new sql.TransactionError('begin rechazado', 'EBEGIN')
    transactionControl.begin.mockRejectedValue(original)
    const work = vi.fn()
    const gateway = new MssqlCommandGateway(connection)

    const operation = gateway.runInTransaction(store, work)

    await expect(operation).rejects.toBeInstanceOf(DatabaseTransactionErrorException)
    expect(work).not.toHaveBeenCalled()
    expect(transactionControl.constructRequest).not.toHaveBeenCalled()
    expect(transactionControl.commit).not.toHaveBeenCalled()
    expect(transactionControl.rollback).toHaveBeenCalledTimes(1)
  })

  it('debería hacer rollback tras un fallo de commit y traducir a DatabaseTransactionErrorException', async () => {
    const original = new sql.TransactionError('commit rechazado', 'ECOMMIT')
    transactionControl.commit.mockRejectedValue(original)
    const work = vi.fn(async () => 'resultado')
    const gateway = new MssqlCommandGateway(connection)

    const operation = gateway.runInTransaction(store, work)

    await expect(operation).rejects.toBeInstanceOf(DatabaseTransactionErrorException)
    expect(transactionControl.rollback).toHaveBeenCalledTimes(1)
    expectCallOrder(
      work.mock.invocationCallOrder[0],
      transactionControl.commit.mock.invocationCallOrder[0],
      transactionControl.rollback.mock.invocationCallOrder[0],
    )
  })

  it('debería permitir un rollback explícito sin confirmar la transacción', async () => {
    const gateway = new MssqlCommandGateway(connection)

    const result = await gateway.runInTransaction(store, async ({ rollback }) => {
      await rollback()
      return null
    })

    expect(result).toBeNull()
    expect(transactionControl.rollback).toHaveBeenCalledTimes(1)
    expect(transactionControl.commit).not.toHaveBeenCalled()
  })

  it('debería hacer rollback y propagar crudo un error de mapeo del callback', async () => {
    const mappingError = new Error('fila inválida')
    const gateway = new MssqlCommandGateway(connection)

    const operation = gateway.runInTransaction(store, async () => {
      throw mappingError
    })

    await expect(operation).rejects.toBe(mappingError)
    expect(transactionControl.rollback).toHaveBeenCalledTimes(1)
    expect(transactionControl.commit).not.toHaveBeenCalled()
  })

  it('debería traducir el error de escritura a DatabaseRequestErrorException cuando también falla el rollback', async () => {
    const original = new sql.RequestError('trabajo rechazado', 'EREQUEST')
    const rollbackError = new sql.TransactionError('rollback rechazado', 'EROLLBACK')
    transactionControl.request.query.mockRejectedValue(original)
    transactionControl.rollback.mockRejectedValue(rollbackError)
    const gateway = new MssqlCommandGateway(connection)

    const operation = gateway.runInTransaction(store, ctx => ctx.execute({ statement: 'INSERT INTO dbo.LogBusqueda DEFAULT VALUES' }))

    await expect(operation).rejects.toBeInstanceOf(DatabaseRequestErrorException)
    expect(transactionControl.rollback).toHaveBeenCalledTimes(1)
  })
})
