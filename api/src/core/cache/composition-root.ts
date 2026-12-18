import { CACHE_PROVIDER } from '@/config/enviroment'

import { CacheType } from './cache-type'
import type { KeyValueStore } from './key-value-store.port'
import { ValkeyKeyValueStore } from './valkey-key-value-store.adapter'

type CacheRepositoryFactory = () => KeyValueStore

/**
 * Registro de fábricas por proveedor de caché. Añadir un proveedor (p. ej.
 * Redis) es añadir una entrada a este mapa, sin switch ni lógica que mantener.
 */
const cacheRepositories: Partial<Record<CacheType, CacheRepositoryFactory>> = {
  [CacheType.VALKEY]: () => new ValkeyKeyValueStore(),
}

function createCacheRepository(): KeyValueStore {
  const factory = cacheRepositories[CACHE_PROVIDER]
  if (!factory) throw new Error(`[cache] Proveedor de caché no implementado: ${CACHE_PROVIDER}`)
  return factory()
}

/** Único punto de selección del backend de caché. Los consumidores dependen de este singleton. */
export const cacheRepository: KeyValueStore = createCacheRepository()
