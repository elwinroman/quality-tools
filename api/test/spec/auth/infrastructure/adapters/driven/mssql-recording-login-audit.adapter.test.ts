import { LoginAudit } from '@auth/domain/schemas/login-audit'
import { MssqlRecordingLoginAuditAdapter } from '@auth/infrastructure/adapters/driven/mssql-recording-login-audit.adapter'
import type { ForCommanding } from '@platform/store/ports/for-commanding.port'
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

const LOGIN_AUDIT: LoginAudit = {
  idUser: 42,
  database: 'QualityTools',
  accessedAt: new Date('2026-01-01T00:00:00.000Z'),
  sessionId: 'session-abc',
  userAgent: 'Mozilla/5.0',
  ip: '10.0.0.5',
}

describe('MssqlRecordingLoginAuditAdapter.createLoginAudit', () => {
  beforeEach(() => {
    execute.mockReset()
  })

  it('inserts into dbo.AuditoriaAcceso including session metadata', async () => {
    execute.mockResolvedValue({ rows: [], recordsets: [], rowsAffected: [1] })
    const adapter = new MssqlRecordingLoginAuditAdapter(commandGateway)

    const result = await adapter.createLoginAudit(LOGIN_AUDIT)

    expect(result).toBe(true)
    expect(execute).toHaveBeenCalledTimes(1)
    const [command] = execute.mock.calls[0]
    expect(command.statement).toContain('INSERT INTO dbo.AuditoriaAcceso')
    expect(command.statement).toContain('cSessionId')
    expect(command.statement).toContain('cUserAgent')
    expect(command.statement).toContain('cIp')
    expect(command.parameters).toEqual([
      { name: 'idUser', type: { kind: 'integer' }, value: 42 },
      { name: 'database', type: { kind: 'varchar', length: 64 }, value: 'QualityTools' },
      { name: 'accessedAt', type: { kind: 'datetime' }, value: LOGIN_AUDIT.accessedAt },
      { name: 'sessionId', type: { kind: 'varchar', length: 64 }, value: 'session-abc' },
      { name: 'userAgent', type: { kind: 'varchar', length: 512 }, value: 'Mozilla/5.0' },
      { name: 'ip', type: { kind: 'varchar', length: 45 }, value: '10.0.0.5' },
    ])
  })

  it('returns false when no row is affected', async () => {
    execute.mockResolvedValue({ rows: [], recordsets: [], rowsAffected: [0] })
    const adapter = new MssqlRecordingLoginAuditAdapter(commandGateway)

    await expect(adapter.createLoginAudit(LOGIN_AUDIT)).resolves.toBe(false)
  })
})
