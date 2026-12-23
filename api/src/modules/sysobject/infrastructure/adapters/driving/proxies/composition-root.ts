import { resolvingCurrentStore } from '@auth/infrastructure/adapters/driving/proxies/composition-root'
import { mssqlQueryGateway } from '@platform/store/composition-root'
import { MssqlResolvingSysObjectIdsAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-resolving-sysobject-ids.adapter'

/*************************************
 * Inyección de dependencias PROXY
 *
 * Punto único de publicación del módulo sysobject: la resolución de IDs de
 * objetos se expone para que otros módulos la consuman sin conocer su adaptador.
 *************************************/
const compositionRoot = () => {
  // PROXY
  const sysobjectIdResolver = new MssqlResolvingSysObjectIdsAdapter(mssqlQueryGateway, resolvingCurrentStore)

  return { sysobjectIdResolver }
}

export const { sysobjectIdResolver } = compositionRoot()
