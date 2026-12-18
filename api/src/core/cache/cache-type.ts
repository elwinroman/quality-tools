/**
 * Proveedores de backend de caché soportados.
 *
 * Centraliza los identificadores de proveedor en un solo lugar para que la
 * config (`CACHE_PROVIDER`) y el registro de fábricas compartan la misma fuente.
 */
export const CacheType = {
  VALKEY: 'valkey',
  REDIS: 'redis',
} as const

export type CacheType = (typeof CacheType)[keyof typeof CacheType]
