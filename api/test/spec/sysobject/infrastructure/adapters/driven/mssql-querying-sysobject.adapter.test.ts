import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { MssqlQueryingSysObjectAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-querying-sysobject.adapter'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const credentials = { host: 'host', database: 'database', user: 'user', password: 'password' }
const resolver: ForResolvingCurrentStore = {
  resolve: vi.fn(async () => ({
    store: { credentials, origin: CredentialOrigin.User },
    userId: 1,
  })),
}

const query = vi.fn()
const queryGateway: ForQuerying = { query, queryStoredProcedure: vi.fn() }

describe('MssqlQueryingSysObjectAdapter.getRolesById', () => {
  beforeEach(() => {
    query.mockReset()
  })

  it('queries only object-level permissions for the given object_id', async () => {
    query.mockResolvedValue({
      rows: [{ state_desc: 'GRANT', permission_name: 'SELECT', rol: 'analista' }],
    })
    const adapter = new MssqlQueryingSysObjectAdapter(queryGateway, resolver)

    const result = await adapter.getRolesById(42)

    expect(query).toHaveBeenCalledTimes(1)
    const [command] = query.mock.calls[0]
    expect(command.statement).toContain('A.class = 1')
    expect(command.statement).toContain('A.major_id = @id')
    expect(command.statement).toContain('A.minor_id = 0')
    expect(command.statement).not.toContain('sys.objects')
    expect(command.parameters).toEqual([{ name: 'id', type: { kind: 'integer' }, value: 42 }])
    expect(result).toEqual([{ stateDesc: 'GRANT', permissionName: 'SELECT', name: 'analista' }])
  })
})
