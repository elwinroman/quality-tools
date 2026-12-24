import { DatabaseConnectionErrorException } from '@platform/exceptions/store/database-connection-error.exception'
import { MSSQLConnectionPool } from '@platform/store/mssql/mssql-connection-pool'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import type { StoreUserSchema } from '@shared/domain/store'
import sql, { type MSSQL_ERROR_CODE } from 'mssql'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Per-test control for the mocked `ConnectionPool`. `vi.hoisted` lifts this state
 * above the hoisted `vi.mock` factory.
 */
const { connectionPoolControl } = vi.hoisted(() => ({
  connectionPoolControl: {
    nextError: undefined as unknown,
    lastPool: undefined as undefined | { config?: { user: string } },
    closedPools: [] as Array<{ config?: { user: string } }>,
  },
}))

/**
 * Replaces only `ConnectionPool`. The real error classes are preserved from the
 * actual module so `err instanceof sql.ConnectionError` inside the module under
 * test keeps working, and no real socket is ever opened.
 */
vi.mock('mssql', async importOriginal => {
  const actual = await importOriginal<typeof import('mssql')>()
  const interop = actual as typeof actual & { default?: Record<string, unknown> }
  const actualExports = (interop.default ?? actual) as unknown as Record<string, unknown>

  class ConnectionPoolMock {
    config?: { user: string }

    constructor(config?: { user: string }) {
      this.config = config
      connectionPoolControl.lastPool = this
    }

    connect(): Promise<ConnectionPoolMock> {
      if (connectionPoolControl.nextError !== undefined) return Promise.reject(connectionPoolControl.nextError)
      return Promise.resolve(this)
    }

    close(): Promise<void> {
      connectionPoolControl.closedPools.push(this)
      return Promise.resolve()
    }
  }

  return {
    ...actual,
    default: { ...actualExports, ConnectionPool: ConnectionPoolMock },
    ConnectionPool: ConnectionPoolMock,
  }
})

/**
 * Returns the rejection reason of `promise`, or the resolved value when it does
 * not reject. Lets every assertion inspect the rejected error's fields.
 */
async function captureSettled(promise: Promise<unknown>): Promise<unknown> {
  try {
    return await promise
  } catch (error) {
    return error
  }
}

// Distinct credentials per case: the class caches pools by JSON.stringify(config).
const externalLoginCredentials: StoreUserSchema = {
  host: 'auth-external.example.com',
  database: 'external_db',
  user: 'external_user',
  password: 'external_password',
}

const externalSocketCredentials: StoreUserSchema = {
  host: 'unreachable-host.example.com',
  database: 'unreachable_db',
  user: 'unreachable_user',
  password: 'unreachable_password',
}

const internalLoginCredentials: StoreUserSchema = {
  host: 'app-internal.example.com',
  database: 'app_db',
  user: 'app_user',
  password: 'app_password',
}

describe('MSSQLConnectionPool', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    connectionPoolControl.nextError = undefined
    connectionPoolControl.lastPool = undefined
    connectionPoolControl.closedPools = []
  })

  const connectionErrorCases: Array<[string, CredentialOrigin, StoreUserSchema, MSSQL_ERROR_CODE]> = [
    ['usuario externo con ELOGIN', CredentialOrigin.User, externalLoginCredentials, 'ELOGIN'],
    ['usuario externo con ESOCKET', CredentialOrigin.User, externalSocketCredentials, 'ESOCKET'],
    ['credenciales internas con ELOGIN', CredentialOrigin.Application, internalLoginCredentials, 'ELOGIN'],
  ]

  it.each(connectionErrorCases)(
    'clasifica un ConnectionError (%s) como DatabaseConnectionErrorException cuando no hay traductor de negocio registrado',
    async (_label, origin, credentials, code) => {
      connectionPoolControl.nextError = new sql.ConnectionError(`Fallo de conexión ${code}`, code)

      const connection = new MSSQLConnectionPool()
      const error = await captureSettled(connection.connect({ credentials, origin }))

      expect(error).toBeInstanceOf(DatabaseConnectionErrorException)
    },
  )

  it('debería reutilizar el pool para las mismas credenciales', async () => {
    const connection = new MSSQLConnectionPool()
    const store = { credentials: internalLoginCredentials, origin: CredentialOrigin.Application }

    await connection.connect(store)
    const first = connectionPoolControl.lastPool
    await connection.connect(store)

    expect(connectionPoolControl.lastPool).toBe(first)
    expect(connectionPoolControl.closedPools).toHaveLength(0)
  })

  it('debería configurar el pool con los límites recomendados', async () => {
    const connection = new MSSQLConnectionPool()

    await connection.connect({ credentials: internalLoginCredentials, origin: CredentialOrigin.Application })

    expect(connectionPoolControl.lastPool?.config).toMatchObject({
      pool: { max: 4, min: 0, idleTimeoutMillis: 300000 },
    })
  })

  it('debería cerrar los pools inactivos al vencer la TTL', async () => {
    vi.useFakeTimers()
    try {
      const connection = new MSSQLConnectionPool({ idlePoolTtlMillis: 1000 })
      const store = { credentials: internalLoginCredentials, origin: CredentialOrigin.Application }
      await connection.connect(store)
      const pool = connectionPoolControl.lastPool

      vi.advanceTimersByTime(60_000)

      expect(connectionPoolControl.closedPools).toEqual([pool])
    } finally {
      vi.useRealTimers()
    }
  })

  it('debería evictar el pool menos usado al superar el tope de pools', async () => {
    const connection = new MSSQLConnectionPool({ maxPools: 2 })
    const base = { ...internalLoginCredentials }
    const storeOf = (user: string) => ({ credentials: { ...base, user }, origin: CredentialOrigin.Application })

    await connection.connect(storeOf('a'))
    await connection.connect(storeOf('b'))
    await connection.connect(storeOf('c'))

    expect(connectionPoolControl.closedPools).toHaveLength(1)
    expect(connectionPoolControl.closedPools[0]?.config?.user).toBe('a')
  })
})
