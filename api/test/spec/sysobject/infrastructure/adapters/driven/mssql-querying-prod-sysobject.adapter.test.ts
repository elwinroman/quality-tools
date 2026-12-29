import { DatabaseConnectionErrorException } from '@platform/exceptions/store/database-connection-error.exception'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import { ProdDatabaseLoginFailedException } from '@sysobject/domain/exceptions/prod-database-login-failed.exception'
import { ProdDatabaseUnavailableException } from '@sysobject/domain/exceptions/prod-database-unavailable.exception'
import { MssqlQueryingProdSysObjectAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-querying-prod-sysobject.adapter'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const credentials = {
  host: 'prod-host',
  database: 'ProdDB',
  user: 'usuarioSql',
  password: 'secret',
}

vi.mock('@platform/store', () => ({
  DatabaseName: { PREPROD: 'preprod' },
  getStaticDatabaseCredentials: () => ({ credentials, origin: 'application' }),
}))

const query = vi.fn()
const queryStoredProcedure = vi.fn()
const queryGateway: ForQuerying = { query, queryStoredProcedure }

describe('MssqlQueryingProdSysObjectAdapter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('debería indicar base de datos temporalmente no disponible si master acepta el login', async () => {
    queryStoredProcedure.mockRejectedValueOnce(new DatabaseConnectionErrorException('ELOGIN', "Login failed for user 'usuarioSql'."))
    query.mockResolvedValueOnce({ rows: [], recordsets: [], rowsAffected: [] })
    const adapter = new MssqlQueryingProdSysObjectAdapter(queryGateway)

    await expect(adapter.getByNameAndSchema('vwOrders', 'dbo')).rejects.toMatchObject({
      type: 'ProdDatabaseUnavailableException',
      message: expect.stringContaining('base: ProdDB, usuario SQL: usuarioSql'),
      publicResponse: { status: 503, reason: 'retry_later', detail: expect.not.stringContaining('ProdDB') },
    })
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        store: expect.objectContaining({ credentials: expect.objectContaining({ database: 'master' }) }),
        statement: 'SELECT 1',
      }),
    )
  })

  it('debería mostrar el error real de login si master también rechaza el login', async () => {
    const loginError = new DatabaseConnectionErrorException('ELOGIN', "Login failed for user 'usuarioSql'.")
    queryStoredProcedure.mockRejectedValue(loginError)
    query.mockRejectedValue(loginError)
    const adapter = new MssqlQueryingProdSysObjectAdapter(queryGateway)

    await expect(adapter.getByNameAndSchema('vwOrders', 'dbo')).rejects.toMatchObject({
      type: 'ProdDatabaseLoginFailedException',
      message: expect.stringContaining("ELOGIN - Login failed for user 'usuarioSql'."),
      publicResponse: {
        status: 502,
        reason: 'contact_administrator',
        detail: expect.not.stringContaining('usuarioSql'),
      },
    })
  })

  it('debería propagar el error original cuando el fallo de conexión no es ELOGIN', async () => {
    const original = new DatabaseConnectionErrorException('ECONNCLOSED', 'Connection is closed')
    queryStoredProcedure.mockRejectedValueOnce(original)
    const adapter = new MssqlQueryingProdSysObjectAdapter(queryGateway)

    await expect(adapter.getByNameAndSchema('vwOrders', 'dbo')).rejects.toBe(original)
    expect(query).not.toHaveBeenCalled()
  })
})
