import { DatabaseName, getStaticDatabaseCredentials } from '@core/store'
import type { ForQuerying } from '@core/store/ports/for-querying.port'
import { decodeRow, decodeRows } from '@core/utils/decode-recordset.util'
import { ForProdSysObjectRepository } from '@sysobject/domain/ports/driven/for-prod-sysobject-repository.port'
import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject } from '@sysobject/domain/schemas/sysobject'

import {
  prodPermissionRolRowMapper,
  ProdPermissionRolRowSchema,
  prodSysObjectRowMapper,
  ProdSysObjectRowSchema,
} from './prod-sysobject.mapper'

export class MssqlProdSysObjectRepositoryAdapter implements ForProdSysObjectRepository {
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
