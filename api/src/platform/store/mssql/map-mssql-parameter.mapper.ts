import sql from 'mssql'

import type { DatabaseParameter, DatabaseParameterType } from '../schemas/query'

/** Traduce un tipo de parámetro neutral al tipo equivalente del driver mssql. */
export function toSqlType(type: DatabaseParameterType): (() => sql.ISqlType) | sql.ISqlType {
  switch (type.kind) {
    case 'char':
      return sql.Char(type.length)
    case 'varchar':
      return sql.VarChar(type.length)
    case 'integer':
      return sql.Int
    case 'boolean':
      return sql.Bit
    case 'datetime':
      return sql.DateTime
    case 'datetime2':
      return sql.DateTime2
    case 'datetimeoffset':
      return sql.DateTimeOffset(7)
  }
}

/** Enlaza los parámetros neutrales en el request del driver. */
export function bindParameters(request: sql.Request, parameters: readonly DatabaseParameter[] = []): void {
  for (const parameter of parameters) request.input(parameter.name, toSqlType(parameter.type), parameter.value)
}
