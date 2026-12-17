import { MSSQLDatabaseConnection } from '@core/store/mssql/mssql-database-connection'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import type { StoreUserSchema } from '@shared/domain/store'
import sql from 'mssql'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Per-test control for the mocked `ConnectionPool.connect()`.
 * `vi.hoisted` lifts this state above the hoisted `vi.mock` factory.
 */
const { connectionPoolControl } = vi.hoisted(() => ({
  connectionPoolControl: { nextError: undefined as unknown },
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
    connect(): Promise<never> {
      return Promise.reject(connectionPoolControl.nextError)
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

describe('MSSQLDatabaseConnection.connect', () => {
  beforeEach(() => {
    connectionPoolControl.nextError = undefined
  })

  it('relanza el ConnectionError crudo de un usuario externo con ELOGIN (la clasificación la aporta el traductor registrado)', async () => {
    const originalError = new sql.ConnectionError('Login failed for user', 'ELOGIN')
    connectionPoolControl.nextError = originalError

    const connection = new MSSQLDatabaseConnection()
    const error = await captureSettled(connection.connect({ credentials: externalLoginCredentials, origin: CredentialOrigin.User }))

    expect(error).toBe(originalError)
    expect(error).toBeInstanceOf(sql.ConnectionError)
  })

  it('relanza el ConnectionError crudo de un usuario externo con ESOCKET', async () => {
    const originalError = new sql.ConnectionError('Failed to connect to server', 'ESOCKET')
    connectionPoolControl.nextError = originalError

    const connection = new MSSQLDatabaseConnection()
    const error = await captureSettled(connection.connect({ credentials: externalSocketCredentials, origin: CredentialOrigin.User }))

    expect(error).toBe(originalError)
    expect(error).toBeInstanceOf(sql.ConnectionError)
  })

  it('relanza el ConnectionError original cuando las credenciales internas de la aplicación fallan con ELOGIN', async () => {
    const originalError = new sql.ConnectionError('Login failed for application user', 'ELOGIN')
    connectionPoolControl.nextError = originalError

    const connection = new MSSQLDatabaseConnection()
    const error = await captureSettled(connection.connect({ credentials: internalLoginCredentials, origin: CredentialOrigin.Application }))

    expect(error).toBe(originalError)
    expect(error).toBeInstanceOf(sql.ConnectionError)
  })
})
