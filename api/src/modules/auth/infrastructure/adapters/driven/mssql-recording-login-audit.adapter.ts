import { ForRecordingLoginAudit } from '@auth/domain/ports/driven/for-recording-login-audit.port'
import { LoginAudit } from '@auth/domain/schemas/login-audit'
import { traceOperation } from '@platform/observability/trace-operation'
import { DatabaseName, getStaticDatabaseCredentials } from '@platform/store'
import type { ForCommanding } from '@platform/store/ports/for-commanding.port'

@traceOperation()
export class MssqlRecordingLoginAuditAdapter implements ForRecordingLoginAudit {
  private db = getStaticDatabaseCredentials(DatabaseName.APP)

  constructor(private readonly commandGateway: ForCommanding) {}

  async createLoginAudit(loginAudit: LoginAudit): Promise<boolean> {
    const stmt = `
        INSERT INTO dbo.AuditoriaAcceso (idUsuario, cDatabase, dFechaAcceso, cSessionId, cUserAgent, cIp)
        VALUES (@idUser, @database, @accessedAt, @sessionId, @userAgent, @ip)
      `
    const res = await this.commandGateway.execute({
      store: this.db,
      statement: stmt,
      parameters: [
        { name: 'idUser', type: { kind: 'integer' }, value: loginAudit.idUser },
        { name: 'database', type: { kind: 'varchar', length: 64 }, value: loginAudit.database },
        { name: 'accessedAt', type: { kind: 'datetime' }, value: loginAudit.accessedAt },
        { name: 'sessionId', type: { kind: 'varchar', length: 64 }, value: loginAudit.sessionId },
        { name: 'userAgent', type: { kind: 'varchar', length: 512 }, value: loginAudit.userAgent },
        { name: 'ip', type: { kind: 'varchar', length: 45 }, value: loginAudit.ip },
      ],
    })

    if (res.rowsAffected[0] === 1) return true // se ha insertado correctamente (1 fila afectada)
    return false
  }
}
