import { traceOperation } from '@platform/observability/trace-operation'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import type { DatabaseParameter } from '@platform/store/schemas/query'
import { decodeRow, decodeRows } from '@platform/utils/decode-recordset.util'
import { ForQueryingSysObject } from '@sysobject/domain/ports/driven/for-querying-sysobject.port'
import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject, SysObjectSummary, ValidTypeSysObject } from '@sysobject/domain/schemas/sysobject'

import { TIMEZONE_DATABASE } from '@/config/enviroment'

import {
  permissionRolRowMapper,
  PermissionRolRowSchema,
  sysObjectRowMapper,
  SysObjectRowSchema,
  sysObjectSummaryRowMapper,
  SysObjectSummaryRowSchema,
} from './sysobject.mapper'

@traceOperation()
export class MssqlQueryingSysObjectAdapter implements ForQueryingSysObject {
  constructor(
    private readonly queryGateway: ForQuerying,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
  ) {}

  async getBySchemaAndName(schema: string, name: string): Promise<SysObject | null> {
    const { store } = await this.resolvingCurrentStore.resolve()

    const stmt = `
        SELECT
          A.object_id,
          A.name,
          A.type,
          A.type_desc,
          B.schema_id,
          B.name AS schema_name,
          A.create_date,
          A.modify_date,
          C.definition
        FROM sys.objects            A
        INNER JOIN sys.schemas      B ON B.schema_id = A.schema_id
        INNER JOIN sys.sql_modules  C ON C.object_id = A.object_id
        WHERE type IN('P','FN','TR','TF', 'IF', 'V')
          AND B.name = @schema
          AND A.name = @name
      `

    const res = await this.queryGateway.query({
      store,
      statement: stmt,
      parameters: [
        { name: 'schema', type: { kind: 'varchar', length: 128 }, value: schema },
        { name: 'name', type: { kind: 'varchar', length: 128 }, value: name },
      ],
    })

    const row = decodeRow(res.rows, SysObjectRowSchema)

    if (!row) return null

    return sysObjectRowMapper(row, TIMEZONE_DATABASE)
  }

  async getRolesById(id: number): Promise<PermissionRol[]> {
    const { store } = await this.resolvingCurrentStore.resolve()

    const stmt = `
        SELECT 
          A.state_desc,
          A.permission_name, 
          C.name AS rol
        FROM sys.database_permissions A
        INNER JOIN sys.database_principals C ON C.principal_id = A.grantee_principal_id
        WHERE A.class = 1 -- OBJECT_OR_COLUMN
          AND A.major_id = @id -- object_id
          AND A.minor_id = 0 -- 0 = objeto, > 0 = columna
      `
    const res = await this.queryGateway.query({
      store,
      statement: stmt,
      parameters: [{ name: 'id', type: { kind: 'integer' }, value: id }],
    })

    return decodeRows(res.rows, PermissionRolRowSchema).map(permissionRolRowMapper)
  }

  async findByNameAndType(name: string, types: ValidTypeSysObject[]): Promise<SysObjectSummary[]> {
    const { store } = await this.resolvingCurrentStore.resolve()

    const parameters: DatabaseParameter[] = []
    const typeParams = types.map((type, index) => {
      const param = `type${index}`
      parameters.push({ name: param, type: { kind: 'varchar', length: 2 }, value: type })
      return `@${param}`
    })

    const stmt = `
        SELECT TOP 100
          object_id,
          name,
          SCHEMA_NAME(schema_id) AS schema_name,
          type_desc,
          CASE 
            WHEN name LIKE CONCAT(@name, '%') THEN 1
            WHEN name LIKE CONCAT('%', @name, '%') THEN 2
            ELSE 3
          END AS peso
        FROM sys.objects
        WHERE name LIKE CONCAT('%', @name, '%') AND type IN(${typeParams.join(', ')})
        ORDER BY peso,name
      `

    parameters.push({ name: 'name', type: { kind: 'varchar', length: 128 }, value: name })
    const res = await this.queryGateway.query({ store, statement: stmt, parameters })

    return decodeRows(res.rows, SysObjectSummaryRowSchema).map(sysObjectSummaryRowMapper)
  }
}
