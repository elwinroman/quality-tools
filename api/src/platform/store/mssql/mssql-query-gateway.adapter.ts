import type { ForQuerying } from '../ports/for-querying.port'
import { annotateDatabaseError } from '../schemas/database-error'
import type { ProcedureCommand, QueryResult, SqlCommand } from '../schemas/query'
import { translateMssqlError } from './map-mssql-error.mapper'
import { bindParameters } from './map-mssql-parameter.mapper'
import type { MSSQLConnection } from './mssql-connection'

/**
 * Adapter mssql del puerto de LECTURA (`ForQuerying`).
 *
 * Devuelve el resultado en forma neutral (`rows`/`recordsets`/`rowsAffected`) y anota
 * el error crudo del driver con la operación y el statement que falló.
 */
export class MssqlQueryGateway implements ForQuerying {
  constructor(private readonly connection: MSSQLConnection) {}

  async query<T>(command: SqlCommand): Promise<QueryResult<T>> {
    const pool = await this.connection.connect(command.store)
    const request = pool.request()
    bindParameters(request, command.parameters)

    try {
      const result = await request.query<T>(command.statement)
      return { rows: result.recordset, recordsets: result.recordsets, rowsAffected: result.rowsAffected }
    } catch (err) {
      const error = translateMssqlError(err)
      annotateDatabaseError(error, 'query', command.statement)
      throw error
    }
  }

  async queryStoredProcedure<T>(command: ProcedureCommand): Promise<QueryResult<T>> {
    const pool = await this.connection.connect(command.store)
    const request = pool.request()
    bindParameters(request, command.parameters)

    try {
      const result = await request.execute<T>(command.procedure)
      return { rows: result.recordset, recordsets: result.recordsets, rowsAffected: result.rowsAffected }
    } catch (err) {
      const error = translateMssqlError(err)
      annotateDatabaseError(error, 'query', command.procedure)
      throw error
    }
  }
}
