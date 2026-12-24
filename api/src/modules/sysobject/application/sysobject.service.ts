import { traceOperation } from '@platform/observability/trace-operation'
import { ForRetrievingSysObject } from '@sysobject/domain/ports/driving/for-retrieving-sysobject.port'
import { LogObjectContext, LogProdObjectContext } from '@sysobject/domain/schemas/log-object-context'
import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject } from '@sysobject/domain/schemas/sysobject'
import { Usertable } from '@sysobject/domain/schemas/usertable'

import { GetProdSysObjectUseCase } from './use-cases/get-prod-sysobject.use-case'
import { GetSysObjectUseCase } from './use-cases/get-sysobject.use-case'
import { GetSysUsertableUseCase } from './use-cases/get-sysusertable.use-case'

/**
 * Servicio de aplicación de sysobject: implementa el puerto driving de recuperación
 * de objetos y orquesta los casos de uso correspondientes. Sin lógica de negocio.
 */
@traceOperation()
export class SysObjectService implements ForRetrievingSysObject {
  constructor(
    private readonly getSysObjectUC: GetSysObjectUseCase,
    private readonly getSysUsertableUC: GetSysUsertableUseCase,
    private readonly getProdSysObjectUC: GetProdSysObjectUseCase,
  ) {}

  async getSysObjectBySchemaAndName(
    schema: string,
    name: string,
    log: LogObjectContext,
  ): Promise<SysObject & { permission: PermissionRol[] }> {
    return this.getSysObjectUC.executeBySchemaAndName(schema, name, log)
  }

  async getSysUsertableBySchemaAndName(schema: string, name: string, log: LogObjectContext): Promise<Usertable> {
    return this.getSysUsertableUC.executeBySchemaAndName(schema, name, log)
  }

  async getProdSysObject(
    name: string,
    schema: string,
    actionType: number,
    log: LogProdObjectContext,
  ): Promise<SysObject & { permission: PermissionRol[] }> {
    return this.getProdSysObjectUC.execute(name, schema, actionType, log)
  }
}
