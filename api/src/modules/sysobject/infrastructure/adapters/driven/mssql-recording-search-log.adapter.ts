import { traceOperation } from '@platform/observability/trace-operation'
import { DatabaseName, getStaticDatabaseCredentials } from '@platform/store'
import type { ForCommanding } from '@platform/store/ports/for-commanding.port'
import { ForRecordingSearchLog } from '@sysobject/domain/ports/driven/for-recording-search-log.port'
import { SearchLog } from '@sysobject/domain/schemas/search-log'

@traceOperation()
export class MssqlRecordingSearchLogAdapter implements ForRecordingSearchLog {
  private db = getStaticDatabaseCredentials(DatabaseName.APP)

  constructor(private readonly commandGateway: ForCommanding) {}

  async createSearchLog(logSearch: SearchLog): Promise<boolean> {
    const stmt = `
        INSERT INTO dbo.LogBusqueda (idUsuario, idTipoAccion, cDatabase, cSchema, cBusqueda, cType, lProduccion, dFechaBusqueda)
        VALUES (@idUser, @actionType, @database, @schema, @search, @type, @isProduction, @createdAt)
      `
    const res = await this.commandGateway.execute({
      store: this.db,
      statement: stmt,
      parameters: [
        { name: 'idUser', type: { kind: 'integer' }, value: logSearch.idUser },
        { name: 'actionType', type: { kind: 'integer' }, value: logSearch.actionType },
        { name: 'database', type: { kind: 'varchar', length: 64 }, value: logSearch.database },
        { name: 'schema', type: { kind: 'varchar', length: 64 }, value: logSearch.schema },
        { name: 'search', type: { kind: 'varchar', length: 128 }, value: logSearch.search },
        { name: 'type', type: { kind: 'char', length: 2 }, value: logSearch.type },
        { name: 'isProduction', type: { kind: 'boolean' }, value: logSearch.isProduction },
        { name: 'createdAt', type: { kind: 'datetime' }, value: logSearch.createdAt },
      ],
    })

    if (res.rowsAffected[0] === 1) return true // se ha insertado correctamente (1 fila afectada)
    return false
  }
}
