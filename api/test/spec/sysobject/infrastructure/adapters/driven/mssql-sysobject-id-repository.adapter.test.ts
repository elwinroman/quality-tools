import { ForCurrentStoreContextResolving } from '@auth/domain/ports/driven/for-current-store-context-resolving.port'
import type { ForQuerying } from '@core/store/ports/for-querying.port'
import type { DatabaseParameter } from '@core/store/schemas/query'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { MssqlSysObjectIdRepositoryAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-sysobject-id-repository.adapter'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const credentials = { host: 'host', database: 'database', user: 'user', password: 'password' }

const currentStoreContextResolver: ForCurrentStoreContextResolving = {
  resolve: vi.fn(async () => ({
    authContext: { userId: 1, sessionId: 'session' },
    store: { credentials, origin: CredentialOrigin.User },
  })),
}

const query = vi.fn()
const queryGateway: ForQuerying = { query, queryStoredProcedure: vi.fn() }

describe('MssqlSysObjectIdRepositoryAdapter.findIDsByNameAndSchema', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    query.mockResolvedValue({ rows: [] })
  })

  it('debería enviar un nombre con apóstrofe como parámetro enlazado en vez de interpolarlo en el SQL', async () => {
    query.mockResolvedValue({ rows: [{ object_id: 7 }] })

    const adapter = new MssqlSysObjectIdRepositoryAdapter(queryGateway, currentStoreContextResolver)
    const result = await adapter.findIDsByNameAndSchema([{ schema: "Ven'tas", name: "O'Brien" }])

    expect(result).toEqual([7])

    const [command] = query.mock.calls[0]
    // el SQL es fijo: ni el apóstrofe ni los nombres crudos viajan dentro de la sentencia
    expect(command.statement).toContain('FROM (VALUES')
    expect(command.statement).not.toContain("O'Brien")
    expect(command.statement).not.toContain("Ven'tas")

    expect(command.parameters).toEqual([
      { name: 'schema0', type: { kind: 'varchar', length: 255 }, value: "Ven'tas" },
      { name: 'name0', type: { kind: 'varchar', length: 255 }, value: "O'Brien" },
    ])
  })

  it('debería conservar el orden de entrada en los parámetros y en el ORDER BY', async () => {
    query.mockResolvedValue({ rows: [{ object_id: 10 }, { object_id: null }] })

    const adapter = new MssqlSysObjectIdRepositoryAdapter(queryGateway, currentStoreContextResolver)
    const result = await adapter.findIDsByNameAndSchema([
      { schema: 'dbo', name: 'primera' },
      { schema: 'dbo', name: 'segunda' },
    ])

    // una fila por objeto, en el mismo orden; el NULL del objeto inexistente se conserva
    expect(result).toEqual([10, null])

    const [command] = query.mock.calls[0]
    expect(command.statement).toContain('ORDER BY v.ordinal ASC')
    expect(command.parameters?.map((p: DatabaseParameter) => [p.name, p.value])).toEqual([
      ['schema0', 'dbo'],
      ['name0', 'primera'],
      ['schema1', 'dbo'],
      ['name1', 'segunda'],
    ])
  })

  it('debería devolver un arreglo vacío sin consultar cuando no hay objetos', async () => {
    const adapter = new MssqlSysObjectIdRepositoryAdapter(queryGateway, currentStoreContextResolver)

    const result = await adapter.findIDsByNameAndSchema([])

    expect(result).toEqual([])
    expect(query).not.toHaveBeenCalled()
  })

  it('debería consultar con el store resuelto del contexto', async () => {
    const adapter = new MssqlSysObjectIdRepositoryAdapter(queryGateway, currentStoreContextResolver)

    await adapter.findIDsByNameAndSchema([{ schema: 'dbo', name: 'objeto' }])

    const [command] = query.mock.calls[0]
    expect(command.store).toEqual({ credentials, origin: CredentialOrigin.User })
  })

  it('debería propagar crudo el fallo del gateway', async () => {
    const failure = new Error('conexión rechazada')
    query.mockRejectedValue(failure)

    const adapter = new MssqlSysObjectIdRepositoryAdapter(queryGateway, currentStoreContextResolver)

    await expect(adapter.findIDsByNameAndSchema([{ schema: 'dbo', name: 'objeto' }])).rejects.toBe(failure)
  })
})
