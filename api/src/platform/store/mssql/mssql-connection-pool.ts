import { createHash } from 'node:crypto'

import { traceOperation } from '@platform/observability/trace-operation'
import type { StoreCredentials, StoreUserSchema } from '@shared/domain/store'
import sql, { ConnectionPool } from 'mssql'

import { translateMssqlError } from './map-mssql-error.mapper'
import type { MSSQLConnection } from './mssql-connection'

/** Mapa de conexiones activas, claveada por un hash de las credenciales. */
interface PoolStack {
  [key: string]: ConnectionPool
}

/** Ajustes de tamaño y vida del pool. Expuestos para poder afinarlos sin tocar el código. */
export interface ConnectionPoolOptions {
  /** Conexiones físicas simultáneas por pool (default 4). */
  max?: number
  /** Tiempo máximo de inactividad de una conexión física libre (default 5 min). */
  idleTimeoutMillis?: number
  /** Tiempo sin uso tras el cual se cierra y evicta el pool completo (default 10 min). */
  idlePoolTtlMillis?: number
  /** Máximo de pools distintos por credenciales que se mantienen vivos (default 64). */
  maxPools?: number
}

/**
 * Configuración de rendimiento para una arquitectura multi-tenant por credenciales:
 * cada juego de credenciales (usuario + base) tiene su propio pool. `POOL_MAX` es el
 * ancho por pool (bajo, porque un usuario emite queries secuenciales) y `MAX_POOLS`
 * limita cuántos pools vivos se mantienen. Ajustar según la carga real.
 *
 */
const POOL_MAX = 4
const POOL_IDLE_TIMEOUT_MILLIS = 5 * 60 * 1000
const POOL_IDLE_TTL_MILLIS = 10 * 60 * 1000
const POOL_REAP_INTERVAL_MILLIS = 60 * 1000
const MAX_POOLS = 64

/**
 * Obtiene y reutiliza pools de conexión MSSQL, claveados por credenciales.
 *
 * La clave es un hash (SHA-256) sobre la tupla ordenada `host|database|user|password`:
 * no es sensible al orden de propiedades y no retiene la contraseña en texto plano
 * como clave del mapa. El single-flight evita que dos requests concurrentes en arranque
 * frío creen pools duplicados para las mismas credenciales.
 *
 * Los pools se evictan por inactividad (se cierran y se quitan del mapa) y se limita su
 * cantidad total con una política LRU, para no acumular sesiones SQL autenticadas de
 * usuarios que ya no están activos.
 *
 * La conexión no interpreta el origen de las credenciales: conecta con `store.credentials`
 * y, si el login falla, delega la clasificación al traductor registrado (que recibe el
 * origen y el código del error).
 */
@traceOperation({ include: ['connect'] })
export class MSSQLConnectionPool implements MSSQLConnection {
  private pools: PoolStack = {}
  private pendingPools = new Map<string, Promise<ConnectionPool>>()
  private lastUsed = new Map<string, number>()
  private reapTimer?: NodeJS.Timeout

  private readonly max: number
  private readonly idleTimeoutMillis: number
  private readonly idlePoolTtlMillis: number
  private readonly maxPools: number

  constructor(options: ConnectionPoolOptions = {}) {
    this.max = options.max ?? POOL_MAX
    this.idleTimeoutMillis = options.idleTimeoutMillis ?? POOL_IDLE_TIMEOUT_MILLIS
    this.idlePoolTtlMillis = options.idlePoolTtlMillis ?? POOL_IDLE_TTL_MILLIS
    this.maxPools = options.maxPools ?? MAX_POOLS
  }

  /**
   * Obtiene el pool asociado a las credenciales. Si no existe, lo crea.
   * @param store Credenciales de conexión con su origen.
   * @returns Pool de conexión reutilizado o recién creado.
   */
  async connect(store: StoreCredentials): Promise<ConnectionPool> {
    const key = this.computeKey(store.credentials)
    const pool = this.pools[key] ?? (await this.getOrCreatePool(store, key))

    this.lastUsed.set(key, Date.now())
    this.enforcePoolCap(key)
    this.ensureReaper()

    return pool
  }

  /** Clave canónica del pool: hash ordenado de las credenciales, sin contraseña en claro. */
  private computeKey(config: StoreUserSchema): string {
    return createHash('sha256').update(`${config.host}|${config.database}|${config.user}|${config.password}`).digest('hex')
  }

  /** Single-flight: una sola creación de pool por clave, aunque lleguen requests concurrentes. */
  private async getOrCreatePool(store: StoreCredentials, key: string): Promise<ConnectionPool> {
    const pending = this.pendingPools.get(key)
    if (pending) return pending

    const creation = this.createPool(store, key)
    this.pendingPools.set(key, creation)

    try {
      return await creation
    } finally {
      this.pendingPools.delete(key)
    }
  }

  /** Crea y conecta un pool; si el login falla, lo clasifica el traductor registrado. */
  private async createPool(store: StoreCredentials, key: string): Promise<ConnectionPool> {
    const config = store.credentials
    const newConfig = {
      user: config.user,
      password: config.password,
      database: config.database,
      server: config.host,
      pool: {
        max: this.max, // default 4 (POOL_MAX)
        min: 0, // default 0
        idleTimeoutMillis: this.idleTimeoutMillis, // default 300000 ms (5 min)
      },
      options: {
        encrypt: false, // default false
        trustServerCertificate: true, // default true
      },
    }

    try {
      const connected = await new sql.ConnectionPool(newConfig).connect()
      this.pools[key] = connected
      return connected
    } catch (err) {
      const code = err instanceof sql.ConnectionError ? err.code : undefined
      throw translateMssqlError(err, { origin: store.origin, code })
    }
  }

  /** Cierra un pool sin propagar errores: la evicción es best-effort. */
  private async closePool(pool: ConnectionPool | undefined): Promise<void> {
    if (!pool) return
    try {
      await pool.close()
    } catch {
      // El pool ya está cerrado o el driver falló al cerrar: se ignora.
    }
  }

  /**
   * Limita la cantidad de pools vivos: si se supera el tope, se cierra el menos usado
   * (LRU) que no sea el que se acaba de tocar.
   */
  private enforcePoolCap(currentKey: string): void {
    if (Object.keys(this.pools).length <= this.maxPools) return

    let lruKey: string | undefined
    let lruTime = Number.POSITIVE_INFINITY
    for (const [key, usedAt] of this.lastUsed) {
      if (key === currentKey) continue
      if (usedAt < lruTime) {
        lruTime = usedAt
        lruKey = key
      }
    }

    if (lruKey === undefined) return
    const evicted = this.pools[lruKey]
    this.pools = withoutKey(this.pools, lruKey)
    this.lastUsed.delete(lruKey)
    void this.closePool(evicted)
  }

  /** Activa el reaper (una sola vez) que cierra pools inactivos. */
  private ensureReaper(): void {
    if (this.reapTimer) return
    this.reapTimer = setInterval(() => this.reapIdlePools(), POOL_REAP_INTERVAL_MILLIS)
    this.reapTimer.unref?.()
  }

  private reapIdlePools(): void {
    const now = Date.now()
    for (const [key, pool] of Object.entries(this.pools)) {
      const usedAt = this.lastUsed.get(key)
      if (usedAt === undefined || now - usedAt < this.idlePoolTtlMillis) continue

      this.pools = withoutKey(this.pools, key)
      this.lastUsed.delete(key)
      void this.closePool(pool)
    }

    if (Object.keys(this.pools).length === 0) this.stopReaper()
  }

  private stopReaper(): void {
    if (!this.reapTimer) return
    clearInterval(this.reapTimer)
    this.reapTimer = undefined
  }
}

/** Devuelve una copia del mapa de pools sin la clave indicada (los campos son `readonly`). */
function withoutKey(pools: PoolStack, key: string): PoolStack {
  const next: PoolStack = {}
  for (const [existing, pool] of Object.entries(pools)) {
    if (existing !== key) next[existing] = pool
  }
  return next
}
