import type { StoreCredentials } from '@shared/domain/store'

import type { QueryResult, SqlCommand, TransactionCommand } from '../schemas/query'

/** Contexto de ESCRITURA dentro de una transacción abierta. */
export interface CommandTransactionContext {
  /** Ejecuta una escritura (INSERT/UPDATE/MERGE) dentro de la transacción. */
  execute<T>(command: TransactionCommand): Promise<QueryResult<T>>

  /** Revierte la transacción explícitamente. */
  rollback(): Promise<void>
}

/**
 * Contrato de ESCRITURA (CQS). Mutaciones, con transacción donde hace falta.
 * Los repositorios inyectan este puerto para sus comandos.
 */
export interface ForCommanding {
  /** Ejecuta una escritura suelta (una sola sentencia). */
  execute<T>(command: SqlCommand): Promise<QueryResult<T>>

  /** Ejecuta una operación de múltiples escrituras dentro de una transacción. */
  runInTransaction<T>(store: StoreCredentials, operation: (context: CommandTransactionContext) => Promise<T>): Promise<T>
}
