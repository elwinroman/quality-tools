import { InvalidCredentialsException } from '@auth/domain/exceptions/invalid-credentials.exception'
import { MssqlQueryingStoreAdapter } from '@auth/infrastructure/adapters/driven/mssql-querying-store.adapter'
import { DatabaseConnectionErrorException } from '@platform/exceptions/store/database-connection-error.exception'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/enviroment', () => ({ PREPROD_DBNAME: 'preprod' }))

const credentials = { host: 'host', database: 'ProdDB', user: 'user', password: 'secret' }

function emptyResult() {
  return { rows: [], recordsets: [], rowsAffected: [] }
}

describe('MssqlQueryingStoreAdapter', () => {
  const query = vi.fn()
  const queryGateway: ForQuerying = { query, queryStoredProcedure: vi.fn() }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('debería devolver los detalles de la base activa', async () => {
    query.mockResolvedValueOnce({
      rows: [{ name: 'ProdDB', cmptlevel: 160, value: null, server_name: 'SQLSRV' }],
      recordsets: [],
      rowsAffected: [],
    })
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    const details = await adapter.getDetails(credentials)

    expect(details).toEqual({
      name: 'ProdDB',
      compatibility: 160,
      description: null,
      server: 'SQLSRV',
      prodDatabase: 'preprod',
    })
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('debería devolver el permiso de la base activa', async () => {
    query.mockResolvedValueOnce({ rows: [{ viewdefinition_permission: true }], recordsets: [], rowsAffected: [] })
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    const permission = await adapter.getPermission(credentials)

    expect(permission).toEqual({ viewdefinitionPermission: true })
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('debería devolver la lista de bases de datos', async () => {
    query.mockResolvedValueOnce({ rows: [{ name: 'DB1' }, { name: 'DB2' }], recordsets: [], rowsAffected: [] })
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    const databases = await adapter.getDatabases(credentials)

    expect(databases).toEqual(['DB1', 'DB2'])
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('debería reportar base de datos no disponible si master acepta el login', async () => {
    query.mockRejectedValueOnce(new InvalidCredentialsException('Verifique sus credenciales.')).mockResolvedValueOnce(emptyResult())
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    await expect(adapter.getPermission(credentials, { diagnoseUnavailable: true })).rejects.toMatchObject({
      type: 'DatabaseUnavailableException',
      publicResponse: { status: 503, reason: 'database_unavailable' },
      detail: expect.stringContaining('ProdDB'),
    })
    expect(query).toHaveBeenCalledTimes(2)
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        store: { credentials: { ...credentials, database: 'master' }, origin: CredentialOrigin.User },
        statement: 'SELECT 1',
      }),
    )
  })

  it('debería reportar base de datos no disponible si el error ELOGIN ocurre al consultar con un pool existente y master acepta', async () => {
    query
      .mockRejectedValueOnce(new DatabaseConnectionErrorException('ELOGIN', 'Cannot open database "ProdDB" requested by the login.'))
      .mockResolvedValueOnce(emptyResult())
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    await expect(adapter.getPermission(credentials, { diagnoseUnavailable: true })).rejects.toMatchObject({
      type: 'DatabaseUnavailableException',
      publicResponse: { status: 503, reason: 'database_unavailable' },
      detail: expect.stringContaining('ProdDB'),
    })
    expect(query).toHaveBeenCalledTimes(2)
  })

  it('no debería sondear master ante un DatabaseConnectionErrorException que no es ELOGIN', async () => {
    const original = new DatabaseConnectionErrorException('ECONNCLOSED', 'Connection is closed')
    query.mockRejectedValueOnce(original)
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    await expect(adapter.getPermission(credentials, { diagnoseUnavailable: true })).rejects.toBe(original)
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('debería relanzar credenciales inválidas si master también rechaza el login', async () => {
    const loginError = new InvalidCredentialsException('Verifique sus credenciales.')
    query.mockRejectedValueOnce(loginError).mockRejectedValueOnce(loginError)
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    await expect(adapter.getPermission(credentials, { diagnoseUnavailable: true })).rejects.toBe(loginError)
    expect(query).toHaveBeenCalledTimes(2)
  })

  it('debería devolver InvalidCredentialsException si el ELOGIN ocurre con un pool existente y master también rechaza el login', async () => {
    const elogin = new DatabaseConnectionErrorException('ELOGIN', "Login failed for user 'user'.")
    query.mockRejectedValueOnce(elogin).mockRejectedValueOnce(elogin)
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    await expect(adapter.getPermission(credentials, { diagnoseUnavailable: true })).rejects.toMatchObject({
      type: 'InvalidCredentialsException',
    })
    expect(query).toHaveBeenCalledTimes(2)
  })

  it('no debería sondear master cuando el error no es de credenciales inválidas', async () => {
    const original = new Error('fallo de consulta')
    query.mockRejectedValueOnce(original)
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    await expect(adapter.getPermission(credentials, { diagnoseUnavailable: true })).rejects.toBe(original)
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('no debería diagnosticar ni sondear master si no se pide diagnoseUnavailable', async () => {
    const loginError = new InvalidCredentialsException('Verifique sus credenciales.')
    query.mockRejectedValueOnce(loginError)
    const adapter = new MssqlQueryingStoreAdapter(queryGateway)

    await expect(adapter.getPermission(credentials)).rejects.toBe(loginError)
    expect(query).toHaveBeenCalledTimes(1)
  })
})
