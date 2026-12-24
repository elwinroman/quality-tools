import { ForQueryingStore } from '@auth/domain/ports/driven'
import { PermissionStore, StoreInfo } from '@auth/domain/schemas/store'
import { traceOperation } from '@platform/observability/trace-operation'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import { decodeRow, decodeRows } from '@platform/utils/decode-recordset.util'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { StoreCredentials, StoreUserSchema } from '@shared/domain/store'

import { PREPROD_DBNAME } from '@/config/enviroment'

import {
  databaseNameRowMapper,
  DatabaseNameRowSchema,
  storeDetailsRowMapper,
  StoreDetailsRowSchema,
  storePermissionRowMapper,
  StorePermissionRowSchema,
} from './store.mapper'

@traceOperation()
export class MssqlQueryingStoreAdapter implements ForQueryingStore {
  constructor(private readonly queryGateway: ForQuerying) {}

  async getDetails(credential: StoreUserSchema): Promise<StoreInfo> {
    const store: StoreCredentials = { credentials: credential, origin: CredentialOrigin.User }
    const stmt = `
        SELECT
          name,
          cmptlevel,
          value = (SELECT TOP 1 value FROM sys.extended_properties WHERE class = 0),
          @@SERVERNAME AS server_name
        FROM sys.sysdatabases
        WHERE dbid = DB_ID()
      `
    const res = await this.queryGateway.query({ store, statement: stmt })

    const row = decodeRow(res.rows, StoreDetailsRowSchema)

    // la consulta siempre devuelve una fila para la base activa
    if (!row) throw new Error('[auth] La consulta de detalles no devolvió filas.')

    return storeDetailsRowMapper(row, PREPROD_DBNAME)
  }

  async getPermission(credential: StoreUserSchema): Promise<PermissionStore> {
    const store: StoreCredentials = { credentials: credential, origin: CredentialOrigin.User }
    const stmt = `
        SELECT viewdefinition_permission =
          CAST(
              CASE
                  WHEN HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'VIEW DEFINITION') = 1 THEN 1
                  WHEN HAS_PERMS_BY_NAME(SCHEMA_NAME(), 'SCHEMA', 'VIEW DEFINITION') = 1 THEN 1
                  WHEN EXISTS (
                      SELECT 1
                      FROM sys.sql_modules
                      WHERE definition IS NOT NULL
                  ) THEN 1
                  ELSE 0
              END
          AS bit)
      `
    const res = await this.queryGateway.query({ store, statement: stmt })

    const row = decodeRow(res.rows, StorePermissionRowSchema)

    // la consulta siempre devuelve una fila
    if (!row) throw new Error('[auth] La consulta de permisos no devolvió filas.')

    return storePermissionRowMapper(row)
  }

  async getDatabases(credential: StoreUserSchema): Promise<string[] | null> {
    const store: StoreCredentials = { credentials: credential, origin: CredentialOrigin.User }
    const stmt = `
        SELECT name
        FROM sys.databases
        WHERE source_database_id IS NULL
          AND name NOT IN ('tempdb', 'model', 'msdb')
        ORDER BY name
      `
    const res = await this.queryGateway.query({ store, statement: stmt })

    const rows = decodeRows(res.rows, DatabaseNameRowSchema)

    if (rows.length === 0) return null

    return rows.map(databaseNameRowMapper)
  }
}
