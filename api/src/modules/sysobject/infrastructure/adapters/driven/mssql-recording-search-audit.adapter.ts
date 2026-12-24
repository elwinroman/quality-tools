import { traceOperation } from '@platform/observability/trace-operation'
import { DatabaseName, getStaticDatabaseCredentials } from '@platform/store'
import type { ForCommanding } from '@platform/store/ports/for-commanding.port'
import { ForRecordingSearchAudit } from '@sysobject/domain/ports/driven/for-recording-search-audit.port'
import { SearchAudit } from '@sysobject/domain/schemas/search-audit'

@traceOperation()
export class MssqlRecordingSearchAuditAdapter implements ForRecordingSearchAudit {
  private db = getStaticDatabaseCredentials(DatabaseName.APP)

  constructor(private readonly commandGateway: ForCommanding) {}

  async createSearchAudit(searchAudit: SearchAudit): Promise<boolean> {
    const stmt = `
        INSERT INTO dbo.AuditoriaBusqueda (idUsuario, idTipoAccion, cDatabase, cSchema, cBusqueda, cType, lProduccion, dFechaBusqueda, cSessionId, cUserAgent, cIp)
        VALUES (@idUser, @actionType, @database, @schema, @search, @type, @isProduction, @createdAt, @sessionId, @userAgent, @ip)
      `
    const res = await this.commandGateway.execute({
      store: this.db,
      statement: stmt,
      parameters: [
        { name: 'idUser', type: { kind: 'integer' }, value: searchAudit.idUser },
        { name: 'actionType', type: { kind: 'integer' }, value: searchAudit.actionType },
        { name: 'database', type: { kind: 'varchar', length: 64 }, value: searchAudit.database },
        { name: 'schema', type: { kind: 'varchar', length: 64 }, value: searchAudit.schema },
        { name: 'search', type: { kind: 'varchar', length: 128 }, value: searchAudit.search },
        { name: 'type', type: { kind: 'char', length: 2 }, value: searchAudit.type },
        { name: 'isProduction', type: { kind: 'boolean' }, value: searchAudit.isProduction },
        { name: 'createdAt', type: { kind: 'datetime' }, value: searchAudit.createdAt },
        { name: 'sessionId', type: { kind: 'varchar', length: 64 }, value: searchAudit.sessionId },
        { name: 'userAgent', type: { kind: 'varchar', length: 512 }, value: searchAudit.userAgent },
        { name: 'ip', type: { kind: 'varchar', length: 45 }, value: searchAudit.ip },
      ],
    })

    if (res.rowsAffected[0] === 1) return true // se ha insertado correctamente (1 fila afectada)
    return false
  }
}
