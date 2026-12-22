import { ForResolvingCurrentStoreContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import type { ForQuerying } from '@core/store/ports/for-querying.port'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { MssqlQueryingSysObjectRelationsAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-querying-sysobject-relations.adapter'
import sql from 'mssql'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const credentials = { host: 'host', database: 'database', user: 'user', password: 'password' }
const resolver: ForResolvingCurrentStoreContext = {
  resolve: vi.fn(async () => ({
    authContext: { userId: 1, sessionId: 'session' },
    store: { credentials, origin: CredentialOrigin.User },
  })),
}

const query = vi.fn()
const queryGateway: ForQuerying = { query, queryStoredProcedure: vi.fn() }

describe('MssqlQueryingSysObjectRelationsAdapter.findDependenciesBySchemaAndName', () => {
  beforeEach(() => {
    query.mockReset()
  })

  it('debería mapear el fallback ante el error 2020', async () => {
    const incompleteError = Object.assign(new sql.RequestError('dependencias incompletas', 'EREQUEST'), { number: 2020 })
    query.mockRejectedValueOnce(incompleteError)
    query.mockResolvedValueOnce({
      rows: [{ object_id: 7, schema_name: 'dbo', object_name: 'Dependencia', type_desc: 'SQL_STORED_PROCEDURE ' }],
    })
    const adapter = new MssqlQueryingSysObjectRelationsAdapter(queryGateway, resolver)

    const result = await adapter.findDependenciesBySchemaAndName('Origen', 'dbo')

    expect(query).toHaveBeenCalledTimes(2)
    const [mainCommand] = query.mock.calls[0]
    const [fallbackCommand] = query.mock.calls[1]
    expect(mainCommand.statement).toContain('sys.dm_sql_referenced_entities')
    expect(fallbackCommand.statement).toContain('sys.sql_expression_dependencies')
    expect(result).toEqual({
      data: [{ id: 7, schemaName: 'dbo', name: 'Dependencia', typeDesc: 'SQL_STORED_PROCEDURE' }],
      meta: {
        warning: {
          type: 'DependencyMetadataFallback',
          detail: '[dbo.Origen] dependencias incompletas',
          source: 'sys.dm_sql_referenced_entities',
          fallbackSource: 'sys.sql_expression_dependencies',
        },
      },
    })
  })

  it('debería propagar crudo un error no relacionado sin ejecutar el fallback', async () => {
    const unrelatedError = Object.assign(
      new sql.RequestError('The dependencies reported for entity might not include references to all columns', 'EREQUEST'),
      { number: 50000 },
    )
    query.mockRejectedValue(unrelatedError)
    const adapter = new MssqlQueryingSysObjectRelationsAdapter(queryGateway, resolver)

    const operation = adapter.findDependenciesBySchemaAndName('Origen', 'dbo')

    await expect(operation).rejects.toBe(unrelatedError)
    await expect(operation).rejects.toBeInstanceOf(sql.RequestError)
    await expect(operation).rejects.toMatchObject({ number: 50000 })
    expect(query).toHaveBeenCalledTimes(1)
  })
})
