import { logger } from '@platform/observability/infrastructure/logging/logger-instance'
import type { StoreCredentials } from '@shared/domain/store'
import sql from 'mssql'

import type { CommandTransactionContext, ForCommanding } from '../ports/for-commanding.port'
import { annotateDatabaseError } from '../schemas/database-error'
import type { QueryResult, SqlCommand, TransactionCommand } from '../schemas/query'
import { translateMssqlError } from './map-mssql-error.mapper'
import { bindParameters } from './map-mssql-parameter.mapper'
import type { MSSQLConnection } from './mssql-connection'

/**
 * Adapter mssql del puerto de ESCRITURA (`ForCommanding`).
 *
 * Devuelve el resultado en forma neutral (`rows`/`recordsets`/`rowsAffected`) y anota
 * el error crudo del driver con la operación y el statement que falló.
 */
export class MssqlCommandGateway implements ForCommanding {
  constructor(private readonly connection: MSSQLConnection) {}

  async execute<T>(command: SqlCommand): Promise<QueryResult<T>> {
    const pool = await this.connection.connect(command.store)
    const request = pool.request()
    bindParameters(request, command.parameters)

    try {
      const result = await request.query<T>(command.statement)
      return { rows: result.recordset, recordsets: result.recordsets, rowsAffected: result.rowsAffected }
    } catch (err) {
      const error = translateMssqlError(err)
      annotateDatabaseError(error, 'execute', command.statement)
      throw error
    }
  }

  async runInTransaction<T>(store: StoreCredentials, operation: (context: CommandTransactionContext) => Promise<T>): Promise<T> {
    let transaction: sql.Transaction | null = null
    let rolledBack = false

    try {
      const pool = await this.connection.connect(store)
      const activeTransaction = new sql.Transaction(pool)
      transaction = activeTransaction
      await activeTransaction.begin()

      const transactionContext: CommandTransactionContext = {
        execute: async <T>(command: TransactionCommand): Promise<QueryResult<T>> => this.runTransactionWrite<T>(activeTransaction, command),
        rollback: async () => {
          await activeTransaction.rollback()
          rolledBack = true
        },
      }

      const result = await operation(transactionContext)

      if (!rolledBack) await activeTransaction.commit()

      return result
    } catch (err) {
      if (transaction) {
        try {
          await transaction.rollback()
        } catch (rollbackError) {
          // El rollback falló, pero el error original es el que debe propagarse sin reemplazo.
          logger.error('[auth] Error al hacer rollback:', { rollbackError })
        }
      }

      throw translateMssqlError(err)
    }
  }

  private async runTransactionWrite<T>(transaction: sql.Transaction, command: TransactionCommand): Promise<QueryResult<T>> {
    const request = new sql.Request(transaction)
    bindParameters(request, command.parameters)

    try {
      const result = await request.query<T>(command.statement)
      return { rows: result.recordset, recordsets: result.recordsets, rowsAffected: result.rowsAffected }
    } catch (err) {
      const error = translateMssqlError(err)
      annotateDatabaseError(error, 'execute', command.statement)
      throw error
    }
  }
}
