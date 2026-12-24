import { ForResolvingObjectIds, ObjectIdentifier } from '@busqueda-reciente/domain/ports/driven/for-resolving-object-ids.port'
import { traceOperation } from '@platform/observability/trace-operation'
import { ForResolvingSysObjectIds } from '@sysobject/domain/ports/driving/for-resolving-sysobject-ids.port'

/**
 * Frontera de busqueda-reciente hacia el módulo sysobject: consume la resolución
 * de IDs publicada por sysobject, sin acoplarse a su adaptador concreto. La
 * composición inyecta el proxy publicado por sysobject.
 */
@traceOperation()
export class SysobjectIdResolverAdapter implements ForResolvingObjectIds {
  constructor(private readonly resolvingSysObjectIds: ForResolvingSysObjectIds) {}

  findIDsByNameAndSchema(objects: ObjectIdentifier[]): Promise<(number | null)[]> {
    return this.resolvingSysObjectIds.findIDsByNameAndSchema(objects)
  }
}
