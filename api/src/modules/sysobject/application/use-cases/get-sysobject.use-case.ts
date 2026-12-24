import { Logger } from '@platform/logging/logger.port'
import { TIPO_ACCION } from '@sysobject/application/constants/action-type.constant'
import { SysObjectNotFoundException } from '@sysobject/domain/exceptions/sysobject-not-found.exception'
import { ForQueryingSysObject } from '@sysobject/domain/ports/driven/for-querying-sysobject.port'
import { ForRegisteringBusquedaReciente } from '@sysobject/domain/ports/driven/for-registering-busqueda-reciente.port'
import { LogObjectContext } from '@sysobject/domain/schemas/log-object-context'
import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject } from '@sysobject/domain/schemas/sysobject'

import { RegisterSearchAuditUseCase } from './register-search-audit.use-case'

export class GetSysObjectUseCase {
  constructor(
    private readonly queryingSysObject: ForQueryingSysObject,
    private readonly registerSearchAuditUC: RegisterSearchAuditUseCase,
    private readonly registeringBusquedaReciente: ForRegisteringBusquedaReciente,
    private readonly logger: Logger,
  ) {}

  async executeBySchemaAndName(schema: string, name: string, log: LogObjectContext): Promise<SysObject & { permission: PermissionRol[] }> {
    const sysObject = await this.queryingSysObject.getBySchemaAndName(schema, name)
    if (!sysObject) throw new SysObjectNotFoundException(`${schema}.${name}`)

    return this.buildResponse(sysObject, log)
  }

  private async buildResponse(sysObject: SysObject, log: LogObjectContext): Promise<SysObject & { permission: PermissionRol[] }> {
    const id = sysObject.id
    const roles = await this.queryingSysObject.getRolesById(id)

    const currentDate = new Date()

    await this.registerSearchAuditUC.execute({
      idUser: log.idUser,
      actionType: TIPO_ACCION.BusquedaRegular,
      database: log.databaseName,
      schema: sysObject.schemaName,
      search: sysObject.name,
      type: sysObject.type,
      isProduction: false,
      createdAt: currentDate,
      sessionId: log.sessionId,
      userAgent: log.userAgent,
      ip: log.ip,
    })

    // Cada vez que se realiza una búsqueda también guarda el timestamp como búsqueda reciente
    await this.registeringBusquedaReciente.registerBusquedaReciente({
      idUser: log.idUser,
      database: log.databaseName,
      schema: sysObject.schemaName,
      objectName: sysObject.name,
      type: sysObject.type,
      dateSearch: currentDate,
      isActive: true,
    })

    this.logger.info('[sysobject] Objeto recuperado', {
      actionDetails: {
        objectId: sysObject.id,
        objectName: sysObject.name,
        type: sysObject.type,
        schema: sysObject.schemaName,
        database: log.databaseName,
        rolesCount: roles.length,
      },
    })

    return { ...sysObject, permission: roles }
  }
}
