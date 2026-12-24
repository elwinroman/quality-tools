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

/**
 * Obtiene y reutiliza pools de conexión MSSQL, claveados por credenciales.
 *
 * La clave es un hash (SHA-256) sobre la tupla ordenada `host|database|user|password`:
 * no es sensible al orden de propiedades y no retiene la contraseña en texto plano
 * como clave del mapa. El single-flight evita que dos requests concurrentes en arranque
 * frío creen pools duplicados para las mismas credenciales.
 *
 * La conexión no interpreta el origen de las credenciales: conecta con `store.credentials`
 * y, si el login falla, delega la clasificación al traductor registrado (que recibe el
 * origen y el código del error). Esta clase no contiene instrumentación: es el punto de
 * intercepción natural para un aspecto (Proxy) aplicado en la composición, que mida o
 * trace sin invadir el store.
 */
@traceOperation({ include: ['connect'] })
export class MSSQLConnectionPool implements MSSQLConnection {
  private pools: PoolStack = {}
  private pendingPools = new Map<string, Promise<ConnectionPool>>()

  /**
   * Obtiene una conexión de la base de datos. Si no existe, la crea.
   * @param store Credenciales de conexión con su origen.
   * @returns Pool de conexión reutilizado o recién creado.
   */
  async connect(store: StoreCredentials): Promise<ConnectionPool> {
    const key = this.computeKey(store.credentials)

    const cached = this.pools[key]
    if (cached) return cached

    return this.getOrCreatePool(store, key)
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
        max: 10,
        min: 0,
        idleTimeoutMillis: 10000,
      },
      options: {
        encrypt: false,
        trustServerCertificate: true,
      },
    }

    try {
      const pool = await new sql.ConnectionPool(newConfig).connect()
      this.pools[key] = pool
      return pool
    } catch (err) {
      const code = err instanceof sql.ConnectionError ? err.code : undefined
      throw translateMssqlError(err, { origin: store.origin, code })
    }
  }
}
