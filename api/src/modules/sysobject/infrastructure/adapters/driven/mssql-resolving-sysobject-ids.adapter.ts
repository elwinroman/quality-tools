import { traceOperation } from '@platform/observability/trace-operation'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import type { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import type { DatabaseParameter } from '@platform/store/schemas/query'
import { decodeRows } from '@platform/utils/decode-recordset.util'
import type { ForResolvingSysObjectIds, SysObjectIdentifier } from '@sysobject/domain/ports/driving/for-resolving-sysobject-ids.port'

import { sysobjectIdRowMapper, SysObjectIdRowSchema } from './sysobject-id.mapper'

@traceOperation()
export class MssqlResolvingSysObjectIdsAdapter implements ForResolvingSysObjectIds {
  constructor(
    private readonly queryGateway: ForQuerying,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
  ) {}

  async findIDsByNameAndSchema(sysObjects: SysObjectIdentifier[]): Promise<(number | null)[]> {
    // con cero objetos no hay nada que resolver: se evita abrir conexión y el lote `VALUES ;` inválido
    if (sysObjects.length === 0) return []

    const { store } = await this.resolvingCurrentStore.resolve()

    // Los valores viajan como parámetros enlazados (nunca interpolados). Se arma una tabla `VALUES`
    // en lugar de `OPENJSON ... WITH (...)`: esa construcción producía "Incorrect syntax near '$.id'"
    // en el entorno, así que se evita depender de las funciones JSON. El ordinal conserva el orden de
    // entrada. El tope de 2100 parámetros de SQL Server no se alcanza: la lista que llega acá es corta
    // (2 parámetros por objeto).
    const parameters: DatabaseParameter[] = sysObjects.flatMap((row, index) => [
      { name: `schema${index}`, type: { kind: 'varchar', length: 255 }, value: row.schema },
      { name: `name${index}`, type: { kind: 'varchar', length: 255 }, value: row.name },
    ])
    const valueRows = sysObjects.map((_, index) => `(${index}, @schema${index}, @name${index})`).join(', ')

    const stmt = `
        SELECT OBJECT_ID(CONCAT(v.schema_name, '.', v.object_name)) AS object_id
        FROM (VALUES ${valueRows}) AS v(ordinal, schema_name, object_name)
        ORDER BY v.ordinal ASC
      `

    // `ORDER BY v.ordinal ASC` sobre el índice de entrada conserva una fila por objeto en el orden original
    const res = await this.queryGateway.query({
      store,
      statement: stmt,
      parameters,
    })

    return decodeRows(res.rows, SysObjectIdRowSchema).map(sysobjectIdRowMapper)
  }
}
