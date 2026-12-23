import { User } from '@auth/domain/schemas/user'
import { MssqlManagingUsersAdapter } from '@auth/infrastructure/adapters/driven/mssql-managing-users.adapter'
import type { CommandTransactionContext, ForCommanding } from '@platform/store/ports/for-commanding.port'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import type { StoreCredentials } from '@shared/domain/store'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@platform/store', () => ({
  DatabaseName: { APP: 'APP' },
  getStaticDatabaseCredentials: () => ({
    credentials: { host: 'host', database: 'database', user: 'user', password: 'password' },
    origin: 'application',
  }),
}))

describe('MssqlManagingUsersAdapter.getOrCreate', () => {
  const queryGateway = { query: vi.fn(), queryStoredProcedure: vi.fn() } as unknown as ForQuerying
  const transactionExecute = vi.fn()
  const rollback = vi.fn()

  const commandGateway: ForCommanding = {
    execute: vi.fn(),
    runInTransaction: async <T>(_store: StoreCredentials, operation: (context: CommandTransactionContext) => Promise<T>): Promise<T> =>
      operation({ execute: transactionExecute, rollback }),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    rollback.mockResolvedValue(undefined)
  })

  it('debería solicitar rollback y devolver null cuando el MERGE no devuelve una fila', async () => {
    transactionExecute.mockResolvedValue({ rows: [] })
    const adapter = new MssqlManagingUsersAdapter(queryGateway, commandGateway)

    const user = User.create({
      user: 'usuario',
      host: 'servidor',
      aliasHost: 'alias',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      isActive: true,
    })

    const result = await adapter.getOrCreate(user.toValue(), 'database')

    expect(result).toBeNull()
    expect(rollback).toHaveBeenCalledTimes(1)
  })
})
