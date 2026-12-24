import { traceOperation } from '@platform/observability/trace-operation'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import type { DatabaseParameter, QueryResult } from '@platform/store/schemas/query'
import { decodeRows } from '@platform/utils/decode-recordset.util'
import { ForQueryingSysObjectRelations } from '@sysobject/domain/ports/driven/for-querying-sysobject-relations.port'
import {
  SysObjectDependency,
  SysObjectDependent,
  SysObjectRelationsResult,
  SysObjectRelationsWarning,
} from '@sysobject/domain/schemas/sysobject'
import sql from 'mssql'

import { sysObjectRelationRowMapper, SysObjectRelationRowSchema } from './sysobject.mapper'

@traceOperation({ exclude: ['isIncompleteDependencyMetadataError', 'buildDependencyFallbackWarning'] })
export class MssqlQueryingSysObjectRelationsAdapter implements ForQueryingSysObjectRelations {
  constructor(
    private readonly queryGateway: ForQuerying,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
  ) {}

  private isIncompleteDependencyMetadataError(err: unknown): boolean {
    // El ejecutor propaga el error crudo del driver: se inspecciona directamente el request error.
    return err instanceof sql.RequestError && err.number === 2020
  }

  private buildDependencyFallbackWarning(
    err: unknown,
    source: SysObjectRelationsWarning['source'],
    fullName: string,
  ): SysObjectRelationsWarning {
    const detail = err instanceof Error ? err.message : String(err)

    return {
      type: 'DependencyMetadataFallback',
      detail: `[${fullName}] ${detail}`,
      source,
      fallbackSource: 'sys.sql_expression_dependencies',
    }
  }

  async findDependentsBySchemaAndName(name: string, schema: string): Promise<SysObjectRelationsResult<SysObjectDependent>> {
    const { store } = await this.resolvingCurrentStore.resolve()

    const fullName = `${schema}.${name}`
    const stmt = `
        SELECT
          A.referencing_id object_id,
          COALESCE(A.referencing_schema_name, SCHEMA_NAME(B.schema_id)) schema_name,
          COALESCE(A.referencing_entity_name, B.name) object_name,
          B.type_desc
        FROM sys.dm_sql_referencing_entities (
          @fullName,
          'OBJECT'
        ) AS A
        LEFT JOIN sys.objects AS B
          ON B.object_id = A.referencing_id
        ORDER BY
          schema_name,
          object_name
      `

    const parameters: DatabaseParameter[] = [{ name: 'fullName', type: { kind: 'varchar', length: 192 }, value: fullName }]
    let res: QueryResult<unknown>
    let warning: SysObjectRelationsWarning | undefined
    const getFallbackDependents = async () => {
      const fallbackStmt = `
          SELECT DISTINCT
            A.referencing_id object_id,
            SCHEMA_NAME(B.schema_id) schema_name,
            B.name object_name,
            B.type_desc
          FROM sys.sql_expression_dependencies A
          INNER JOIN sys.objects B
            ON B.object_id = A.referencing_id
          WHERE
            A.referenced_id = OBJECT_ID(@fullName)
            OR (
              A.referenced_schema_name = @schema
              AND A.referenced_entity_name = @name
            )
          ORDER BY
            schema_name,
            object_name
        `

      return this.queryGateway.query<unknown>({
        store,
        statement: fallbackStmt,
        parameters: [
          ...parameters,
          { name: 'schema', type: { kind: 'varchar', length: 128 }, value: schema },
          { name: 'name', type: { kind: 'varchar', length: 128 }, value: name },
        ],
      })
    }

    try {
      res = await this.queryGateway.query({ store, statement: stmt, parameters })
    } catch (err) {
      if (!this.isIncompleteDependencyMetadataError(err)) throw err

      warning = this.buildDependencyFallbackWarning(err, 'sys.dm_sql_referencing_entities', fullName)
      res = await getFallbackDependents()
    }

    const data = decodeRows(res.rows, SysObjectRelationRowSchema).map(sysObjectRelationRowMapper)

    return warning ? { data, meta: { warning } } : { data }
  }

  async findDependenciesBySchemaAndName(name: string, schema: string): Promise<SysObjectRelationsResult<SysObjectDependency>> {
    const { store } = await this.resolvingCurrentStore.resolve()

    const fullName = `${schema}.${name}`
    const stmt = `
        SELECT
          A.referenced_id object_id,
          COALESCE(A.referenced_schema_name, SCHEMA_NAME(B.schema_id)) schema_name,
          COALESCE(A.referenced_entity_name, B.name) object_name,
          B.type_desc
        FROM sys.dm_sql_referenced_entities (
          @fullName,
          'OBJECT'
        ) A
        LEFT JOIN sys.objects B
          ON B.object_id = A.referenced_id
        WHERE A.referenced_minor_id = 0
        ORDER BY
          schema_name,
          object_name
      `

    const parameters: DatabaseParameter[] = [{ name: 'fullName', type: { kind: 'varchar', length: 192 }, value: fullName }]
    let res: QueryResult<unknown>
    let warning: SysObjectRelationsWarning | undefined
    const getFallbackDependencies = async () => {
      const fallbackStmt = `
          SELECT DISTINCT
            A.referenced_id object_id,
            COALESCE(A.referenced_schema_name, SCHEMA_NAME(B.schema_id)) schema_name,
            COALESCE(A.referenced_entity_name, B.name) object_name,
            B.type_desc
          FROM sys.sql_expression_dependencies A
          LEFT JOIN sys.objects B
            ON B.object_id = A.referenced_id
          WHERE
            A.referencing_id = OBJECT_ID(@fullName)
            AND ISNULL(A.referenced_minor_id, 0) = 0
          ORDER BY
            schema_name,
            object_name
        `

      return this.queryGateway.query<unknown>({
        store,
        statement: fallbackStmt,
        parameters,
      })
    }

    try {
      res = await this.queryGateway.query({ store, statement: stmt, parameters })
    } catch (err) {
      if (!this.isIncompleteDependencyMetadataError(err)) throw err

      warning = this.buildDependencyFallbackWarning(err, 'sys.dm_sql_referenced_entities', fullName)
      res = await getFallbackDependencies()
    }

    const data = decodeRows(res.rows, SysObjectRelationRowSchema).map(sysObjectRelationRowMapper)

    return warning ? { data, meta: { warning } } : { data }
  }
}
