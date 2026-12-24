import { ForManagingUsers } from '@auth/domain/ports/driven'
import { PersistedUser, PrimitiveUser } from '@auth/domain/schemas/user'
import { traceOperation } from '@platform/observability/trace-operation'
import { DatabaseName, getStaticDatabaseCredentials } from '@platform/store'
import type { ForCommanding } from '@platform/store/ports/for-commanding.port'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import { decodeRow } from '@platform/utils/decode-recordset.util'

import { userRowMapper, UserRowSchema } from './user.mapper'

@traceOperation()
export class MssqlManagingUsersAdapter implements ForManagingUsers {
  private db = getStaticDatabaseCredentials(DatabaseName.APP)

  constructor(
    private readonly queryGateway: ForQuerying,
    private readonly commandGateway: ForCommanding,
  ) {}

  async getOrCreate(user: PrimitiveUser, _userDatabase: string): Promise<PersistedUser | null> {
    return this.commandGateway.runInTransaction(this.db, async ({ execute, rollback }) => {
      const stmt = `
        MERGE INTO dbo.Usuario AS target
        USING (
            SELECT 
                @hashId AS hashId, @user AS usuario, @host AS server, 
                @aliasHost AS aliasServer, @createdAt AS fechaRegistro, 
                @isActive AS vigente
            ) AS source
        ON target.cHashUsuarioUID = source.hashId
        WHEN MATCHED THEN
            --============================================================
            -- Si el registro existe, devuelve el registro existente
            --============================================================
            UPDATE SET 
                target.cHashUsuarioUID = target.cHashUsuarioUID  -- No hay cambios reales
        WHEN NOT MATCHED THEN
            --============================================================
            -- Si no existe, realiza la inserción
            --============================================================
            INSERT (cHashUsuarioUID, cUsuario, cServer, cAliasServer, dFechaRegistro, lVigente)
            VALUES (source.hashId, source.usuario, source.server, source.aliasServer, source.fechaRegistro, source.vigente)
        OUTPUT INSERTED.idUsuario, INSERTED.cHashUsuarioUID, INSERTED.cUsuario, 
            INSERTED.cServer, INSERTED.cAliasServer, INSERTED.dFechaRegistro, INSERTED.lVigente;
      `

      const res = await execute({
        statement: stmt,
        parameters: [
          { name: 'hashId', type: { kind: 'char', length: 32 }, value: user.hashId.getValue },
          { name: 'user', type: { kind: 'varchar', length: 64 }, value: user.user },
          { name: 'host', type: { kind: 'varchar', length: 64 }, value: user.host },
          { name: 'aliasHost', type: { kind: 'varchar', length: 64 }, value: user.aliasHost },
          { name: 'createdAt', type: { kind: 'datetime2' }, value: user.createdAt },
          { name: 'isActive', type: { kind: 'boolean' }, value: user.isActive },
        ],
      })

      const row = decodeRow(res.rows, UserRowSchema)

      if (!row) {
        await rollback()
        return null
      }

      // se materializa antes del commit: una fila inválida hace rollback de la transacción
      const persistedUser = userRowMapper(row)

      return persistedUser
    })
  }

  async getById(id: number): Promise<PersistedUser | null> {
    const stmt = `
        SELECT
          idUsuario,
          cHashUsuarioUID,
          cUsuario,
          cServer,
          cAliasServer,
          dFechaRegistro,
          lVigente
        FROM dbo.Usuario
        WHERE idUsuario = @id
      `
    const res = await this.queryGateway.query({
      store: this.db,
      statement: stmt,
      parameters: [{ name: 'id', type: { kind: 'integer' }, value: id }],
    })

    const row = decodeRow(res.rows, UserRowSchema)

    if (!row) return null

    return userRowMapper(row)
  }
}
