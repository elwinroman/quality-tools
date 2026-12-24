import type { ForCommanding } from '@platform/store/ports/for-commanding.port'
import { TIPO_ACCION } from '@sysobject/application/constants/action-type.constant'
import { SearchAudit } from '@sysobject/domain/schemas/search-audit'
import { MssqlRecordingSearchAuditAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-recording-search-audit.adapter'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// El adaptador resuelve credenciales estáticas al construirse; se aísla del entorno
// de ejecución para no depender de la desencriptación del `.env`.
vi.mock('@platform/store', () => ({
  DatabaseName: { APP: 'APP' },
  getStaticDatabaseCredentials: () => ({
    credentials: { host: 'host', database: 'database', user: 'user', password: 'password' },
    origin: 'application',
  }),
}))

const execute = vi.fn()
const commandGateway: ForCommanding = { execute, runInTransaction: vi.fn() }

const SEARCH_AUDIT: SearchAudit = {
  idUser: 42,
  actionType: TIPO_ACCION.BusquedaRegular,
  database: 'QualityTools',
  schema: 'dbo',
  search: 'vw_orders',
  type: 'V ',
  isProduction: false,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  sessionId: 'session-abc',
  userAgent: 'Mozilla/5.0',
  ip: '10.0.0.5',
}

describe('MssqlRecordingSearchAuditAdapter.createSearchAudit', () => {
  beforeEach(() => {
    execute.mockReset()
  })

  it('inserts into dbo.AuditoriaBusqueda including session metadata', async () => {
    execute.mockResolvedValue({ rows: [], recordsets: [], rowsAffected: [1] })
    const adapter = new MssqlRecordingSearchAuditAdapter(commandGateway)

    const result = await adapter.createSearchAudit(SEARCH_AUDIT)

    expect(result).toBe(true)
    expect(execute).toHaveBeenCalledTimes(1)
    const [command] = execute.mock.calls[0]
    expect(command.statement).toContain('INSERT INTO dbo.AuditoriaBusqueda')
    expect(command.statement).toContain('cSessionId')
    expect(command.statement).toContain('cUserAgent')
    expect(command.statement).toContain('cIp')
    expect(command.statement).not.toContain('dbo.LogBusqueda')
    expect(command.parameters).toEqual([
      { name: 'idUser', type: { kind: 'integer' }, value: 42 },
      { name: 'actionType', type: { kind: 'integer' }, value: SEARCH_AUDIT.actionType },
      { name: 'database', type: { kind: 'varchar', length: 64 }, value: 'QualityTools' },
      { name: 'schema', type: { kind: 'varchar', length: 64 }, value: 'dbo' },
      { name: 'search', type: { kind: 'varchar', length: 128 }, value: 'vw_orders' },
      { name: 'type', type: { kind: 'char', length: 2 }, value: 'V ' },
      { name: 'isProduction', type: { kind: 'boolean' }, value: false },
      { name: 'createdAt', type: { kind: 'datetime' }, value: SEARCH_AUDIT.createdAt },
      { name: 'sessionId', type: { kind: 'varchar', length: 64 }, value: 'session-abc' },
      { name: 'userAgent', type: { kind: 'varchar', length: 512 }, value: 'Mozilla/5.0' },
      { name: 'ip', type: { kind: 'varchar', length: 45 }, value: '10.0.0.5' },
    ])
  })

  it('returns false when no row is affected', async () => {
    execute.mockResolvedValue({ rows: [], recordsets: [], rowsAffected: [0] })
    const adapter = new MssqlRecordingSearchAuditAdapter(commandGateway)

    await expect(adapter.createSearchAudit(SEARCH_AUDIT)).resolves.toBe(false)
  })
})
