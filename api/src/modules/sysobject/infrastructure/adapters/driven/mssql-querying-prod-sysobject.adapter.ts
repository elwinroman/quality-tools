import { DatabaseConnectionErrorException } from '@platform/exceptions/store/database-connection-error.exception'
import { traceOperation } from '@platform/observability/trace-operation'
import { DatabaseName, getStaticDatabaseCredentials } from '@platform/store'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import { decodeRow, decodeRows } from '@platform/utils/decode-recordset.util'
import type { StoreCredentials } from '@shared/domain/store'
import { ProdDatabaseLoginFailedException } from '@sysobject/domain/exceptions/prod-database-login-failed.exception'
import { ProdDatabaseUnavailableException } from '@sysobject/domain/exceptions/prod-database-unavailable.exception'
import { ForQueryingProdSysObject } from '@sysobject/domain/ports/driven/for-querying-prod-sysobject.port'
import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject } from '@sysobject/domain/schemas/sysobject'

import {
  prodPermissionRolRowMapper,
  ProdPermissionRolRowSchema,
  prodSysObjectRowMapper,
  ProdSysObjectRowSchema,
} from './prod-sysobject.mapper'

@traceOperation({ exclude: ['withProductionLoginDiagnosis', 'isServerLoginAvailable'] })
export class MssqlQueryingProdSysObjectAdapter implements ForQueryingProdSysObject {
  private db = getStaticDatabaseCredentials(DatabaseName.PREPROD)

  constructor(private readonly queryGateway: ForQuerying) {}

  async getByNameAndSchema(name: string, schema: string): Promise<SysObject | null> {
    const res = await this.withProductionLoginDiagnosis(() =>
      this.queryGateway.queryStoredProcedure({
        store: this.db,
        procedure: 'SYS_ObtenerDefinicionSQL_SP',
        parameters: [
          { name: 'object_name', type: { kind: 'varchar', length: 128 }, value: name },
          { name: 'schema_name', type: { kind: 'varchar', length: 64 }, value: schema },
        ],
      }),
    )

    const row = decodeRow(res.rows, ProdSysObjectRowSchema)

    if (!row) return null

    return prodSysObjectRowMapper(row)
  }

  async getRolesById(id: number): Promise<PermissionRol[]> {
    const res = await this.withProductionLoginDiagnosis(() =>
      this.queryGateway.queryStoredProcedure({
        store: this.db,
        procedure: 'SYS_ObtenerRoles_SP',
        parameters: [{ name: 'id', type: { kind: 'integer' }, value: id }],
      }),
    )

    return decodeRows(res.rows, ProdPermissionRolRowSchema).map(prodPermissionRolRowMapper)
  }

  /**
   * Un ELOGIN puede ser credenciales inválidas o una base de datos no disponible
   * (offline/en restauración). Se sondea el login contra `master`: si funciona,
   * el servidor acepta las credenciales y el problema es la base de producción.
   */
  private async withProductionLoginDiagnosis<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run()
    } catch (err) {
      if (!(err instanceof DatabaseConnectionErrorException) || err.code !== 'ELOGIN') throw err

      const { host, database, user } = this.db.credentials

      if (await this.isServerLoginAvailable()) throw new ProdDatabaseUnavailableException(host, database, user)

      throw new ProdDatabaseLoginFailedException(err.code, err.driverMessage, host, database, user)
    }
  }

  private async isServerLoginAvailable(): Promise<boolean> {
    const masterStore: StoreCredentials = {
      credentials: { ...this.db.credentials, database: 'master' },
      origin: this.db.origin,
    }

    try {
      await this.queryGateway.query({ store: masterStore, statement: 'SELECT 1' })
      return true
    } catch {
      return false
    }
  }
}
