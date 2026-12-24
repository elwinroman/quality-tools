import { Logger } from '@platform/logging/logger.port'
import { ProdSysObjectNotFoundException } from '@sysobject/domain/exceptions/prod-sysobject-not-found.exception'
import { ForQueryingProdSysObject } from '@sysobject/domain/ports/driven/for-querying-prod-sysobject.port'
import { LogProdObjectContext } from '@sysobject/domain/schemas/log-object-context'
import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject } from '@sysobject/domain/schemas/sysobject'

import { RegisterSearchAuditUseCase } from './register-search-audit.use-case'

export class GetProdSysObjectUseCase {
  constructor(
    private readonly queryingProdSysObject: ForQueryingProdSysObject,
    private readonly registerSearchAuditUC: RegisterSearchAuditUseCase,
    private readonly logger: Logger,
  ) {}

  async execute(
    name: string,
    schema: string,
    actionType: number,
    log: LogProdObjectContext,
  ): Promise<SysObject & { permission: PermissionRol[] }> {
    const sysObject = await this.queryingProdSysObject.getByNameAndSchema(name, schema)

    if (!sysObject) throw new ProdSysObjectNotFoundException(name, schema)

    const roles = await this.queryingProdSysObject.getRolesById(sysObject.id)

    // registrar el log de busqueda
    const anonymousUser = null
    await this.registerSearchAuditUC.execute({
      idUser: log.idUser ?? anonymousUser,
      actionType,
      database: log.databaseName,
      schema: sysObject.schemaName,
      search: sysObject.name,
      type: sysObject.type,
      isProduction: true,
      createdAt: new Date(),
      sessionId: log.sessionId,
      userAgent: log.userAgent,
      ip: log.ip,
    })

    this.logger.info('[sysobject] Objeto de producción recuperado', {
      actionDetails: {
        objectId: sysObject.id,
        objectName: sysObject.name,
        type: sysObject.type,
        schema: sysObject.schemaName,
        database: log.databaseName,
        rolesCount: roles.length,
        isAnonymous: log.idUser === null,
      },
    })

    return { ...sysObject, permission: roles }
  }
}
