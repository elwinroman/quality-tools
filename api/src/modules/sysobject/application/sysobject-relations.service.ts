import { traceOperation } from '@platform/observability/trace-operation'
import { ForResolvingSysObjectRelations } from '@sysobject/domain/ports/driving/for-resolving-sysobject-relations.port'
import { SysObjectDependency, SysObjectDependent, SysObjectRelationsResult } from '@sysobject/domain/schemas/sysobject'

import { GetSysObjectDependenciesUseCase } from './use-cases/get-sysobject-dependencies.use-case'
import { GetSysObjectDependentsUseCase } from './use-cases/get-sysobject-dependents.use-case'

/**
 * Servicio de aplicación de sysobject: implementa el puerto driving de relación
 * entre objetos y orquesta los casos de uso correspondientes. Sin lógica de negocio.
 */
@traceOperation()
export class SysObjectRelationsService implements ForResolvingSysObjectRelations {
  constructor(
    private readonly getSysObjectDependentsUC: GetSysObjectDependentsUseCase,
    private readonly getSysObjectDependenciesUC: GetSysObjectDependenciesUseCase,
  ) {}

  async getSysObjectDependents(name: string, schema: string): Promise<SysObjectRelationsResult<SysObjectDependent>> {
    return this.getSysObjectDependentsUC.execute(name, schema)
  }

  async getSysObjectDependencies(name: string, schema: string): Promise<SysObjectRelationsResult<SysObjectDependency>> {
    return this.getSysObjectDependenciesUC.execute(name, schema)
  }
}
