import type { ProcedureCommand, QueryResult, SqlCommand } from '../schemas/query'

/**
 * Contrato de LECTURA (CQS). Sólo devuelve filas: jamás abre una transacción ni
 * confirma/revierte. Los repositorios inyectan este puerto para sus consultas.
 */
export interface ForQuerying {
  /** Ejecuta un SELECT en SQL crudo. */
  query<T>(command: SqlCommand): Promise<QueryResult<T>>

  /** Ejecuta una lectura a través de un stored procedure. */
  queryStoredProcedure<T>(command: ProcedureCommand): Promise<QueryResult<T>>
}
