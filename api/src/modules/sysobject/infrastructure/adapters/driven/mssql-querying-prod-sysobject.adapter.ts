import { traceOperation } from '@platform/observability/trace-operation'
import { DatabaseName, getStaticDatabaseCredentials } from '@platform/store'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import { decodeRow, decodeRows } from '@platform/utils/decode-recordset.util'
import { ForQueryingProdSysObject } from '@sysobject/domain/ports/driven/for-querying-prod-sysobject.port'
import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject } from '@sysobject/domain/schemas/sysobject'

import {
  prodPermissionRolRowMapper,
  ProdPermissionRolRowSchema,
  prodSysObjectRowMapper,
  ProdSysObjectRowSchema,
} from './prod-sysobject.mapper'

@traceOperation()
export class MssqlQueryingProdSysObjectAdapter implements ForQueryingProdSysObject {
  private db = getStaticDatabaseCredentials(DatabaseName.PREPROD)

  constructor(private readonly queryGateway: ForQuerying) {}

  async getByNameAndSchema(name: string, schema: string): Promise<SysObject | null> {
    const res = await this.queryGateway.queryStoredProcedure({
      store: this.db,
      procedure: 'SYS_ObtenerDefinicionSQL_SP',
      parameters: [
        { name: 'object_name', type: { kind: 'varchar', length: 128 }, value: name },
        { name: 'schema_name', type: { kind: 'varchar', length: 64 }, value: schema },
      ],
    })

    const row = decodeRow(res.rows, ProdSysObjectRowSchema)

    if (!row) return null

    return prodSysObjectRowMapper(row)
  }

  async getRolesById(id: number): Promise<PermissionRol[]> {
    const res = await this.queryGateway.queryStoredProcedure({
      store: this.db,
      procedure: 'SYS_ObtenerRoles_SP',
      parameters: [{ name: 'id', type: { kind: 'integer' }, value: id }],
    })

    return decodeRows(res.rows, ProdPermissionRolRowSchema).map(prodPermissionRolRowMapper)
  }
}
