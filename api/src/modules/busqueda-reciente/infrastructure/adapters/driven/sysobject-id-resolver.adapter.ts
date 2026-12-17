import { ForSysObjectRepository, SysObject } from '@busqueda-reciente/domain/ports/driven/for-sysobject-repository.port'
import { ForResolvingSysObjectIds } from '@sysobject/domain/ports/driving/for-resolving-sysobject-ids.port'

/**
 * Frontera de busqueda-reciente hacia el módulo sysobject: consume la resolución
 * de IDs publicada por sysobject, sin acoplarse a su adaptador concreto. La
 * composición inyecta el proxy publicado por sysobject.
 */
export class SysobjectIdResolverAdapter implements ForSysObjectRepository {
  constructor(private readonly resolver: ForResolvingSysObjectIds) {}

  findIDsByNameAndSchema(objects: SysObject[]): Promise<(number | null)[]> {
    return this.resolver.findIDsByNameAndSchema(objects)
  }
}
