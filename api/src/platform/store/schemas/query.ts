import type { StoreCredentials } from '@shared/domain/store'

/**
 * Tipo de parámetro SQL en términos neutrales (ANSI-ish), independiente del driver.
 * El adapter de cada proveedor traduce estos kinds a sus tipos concretos (mssql,
 * postgres, etc.), conservando la fidelidad que importa: `char` (fijo) vs `varchar`
 * (variable) y la longitud.
 */
export type DatabaseParameterType =
  | { kind: 'char'; length: number }
  | { kind: 'varchar'; length: number }
  | { kind: 'integer' }
  | { kind: 'boolean' }
  | { kind: 'datetime' }
  | { kind: 'datetime2' }
  | { kind: 'datetimeoffset' }

/** Parámetro enlazado de una operación de base de datos. */
export interface DatabaseParameter {
  name: string
  value: unknown
  type: DatabaseParameterType
}

/** Comando SQL (lectura o escritura) contra unas credenciales de store. */
export interface SqlCommand {
  store: StoreCredentials
  statement: string
  parameters?: readonly DatabaseParameter[]
}

/** Lectura a través de un stored procedure (el nombre del procedimiento). */
export interface ProcedureCommand {
  store: StoreCredentials
  procedure: string
  parameters?: readonly DatabaseParameter[]
}

/** Escritura dentro de una transacción (el store ya viene del `runInTransaction`). */
export interface TransactionCommand {
  statement: string
  parameters?: readonly DatabaseParameter[]
}

/** Resultado de una operación: filas, recordsets adicionales y filas afectadas. */
export interface QueryResult<T> {
  rows: T[]
  recordsets: unknown[][]
  rowsAffected: number[]
}
