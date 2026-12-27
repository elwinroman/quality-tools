import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import type { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import type { SqlCommand } from '@platform/store/schemas/query'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import {
  MssqlQueryingObjectQueriesAdapter,
  OBJECT_QUERIES_QUERY,
} from '@sql-diagnostics/infrastructure/adapters/driven/mssql-querying-object-queries.adapter'
import { describe, expect, it, vi } from 'vitest'

const OBJECT_ID = 1243372440
const credentials = { host: 'host', database: 'Quality', user: 'user', password: 'password' }
const QUERY = {
  objectId: OBJECT_ID,
  fromIntervalStartUtc: new Date('2026-09-22T00:00:00.000Z'),
  toIntervalStartUtcExclusive: new Date('2026-09-22T01:00:00.000Z'),
}

const VALID_ROW = {
  query_text_id: '412',
  query_hash: '0x991B40CC6530F11A',
  query_sql_text: 'SELECT * FROM dbo.Clientes WHERE Activo = 1',
  query_id_count: '3',
  context_count: '2',
  execution_count: '1152',
  total_logical_reads: '12498',
  total_duration_microseconds: '151160',
  total_cpu_microseconds: '149450',
}

function createFixture(rows: unknown[] = []) {
  const query = vi.fn(async (_command: SqlCommand) => ({ rows, recordsets: [rows], rowsAffected: [rows.length] }))
  const queryGateway: ForQuerying = { query: query as unknown as ForQuerying['query'], queryStoredProcedure: vi.fn() }
  const store = { credentials, origin: CredentialOrigin.User }
  const resolve = vi.fn(async () => ({ store, userId: 1 }))
  const resolvingCurrentStore: ForResolvingCurrentStore = { resolve }
  const adapter = new MssqlQueryingObjectQueriesAdapter(queryGateway, resolvingCurrentStore)

  return { adapter, query, resolve, store }
}

describe('MssqlQueryingObjectQueriesAdapter', () => {
  it('debería filtrar por objeto y enlazar la ventana UTC como parámetros tipados', async () => {
    const { adapter, query, store } = createFixture()

    await adapter.findObjectQueriesByIntervalStartWindow(QUERY)

    const command = vi.mocked(query).mock.calls[0][0]
    expect(command.store).toEqual(store)
    expect(command.parameters).toEqual([
      { name: 'ObjectId', type: { kind: 'integer' }, value: OBJECT_ID },
      { name: 'fromIntervalStartUtc', type: { kind: 'datetimeoffset' }, value: QUERY.fromIntervalStartUtc },
      { name: 'toIntervalStartUtcExclusive', type: { kind: 'datetimeoffset' }, value: QUERY.toIntervalStartUtcExclusive },
    ])
    expect(OBJECT_QUERIES_QUERY).toContain('q.object_id = @ObjectId')
    expect(OBJECT_QUERIES_QUERY).toContain('rsi.start_time >= @fromIntervalStartUtc')
    expect(OBJECT_QUERIES_QUERY).toContain('rsi.start_time < @toIntervalStartUtcExclusive')
  })

  it('debería mapear la sentencia consolidada con totales y promedios en ms', async () => {
    const { adapter } = createFixture([VALID_ROW])

    await expect(adapter.findObjectQueriesByIntervalStartWindow(QUERY)).resolves.toEqual([
      {
        queryTextId: 412,
        queryHash: '0x991B40CC6530F11A',
        querySqlText: 'SELECT * FROM dbo.Clientes WHERE Activo = 1',
        executionCount: 1152,
        queryIdCount: 3,
        contextCount: 2,
        totalLogicalReads: 12498,
        totalDurationMs: 151.16,
        totalCpuMs: 149.45,
        avgLogicalReads: 12498 / 1152,
        avgDurationMs: 151.16 / 1152,
        avgCpuMs: 149.45 / 1152,
      },
    ])
  })

  it('debería devolver una colección vacía cuando el objeto no tiene sentencias en la ventana', async () => {
    const { adapter } = createFixture()

    await expect(adapter.findObjectQueriesByIntervalStartWindow(QUERY)).resolves.toEqual([])
  })
})
