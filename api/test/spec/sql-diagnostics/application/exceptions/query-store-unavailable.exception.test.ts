import { toHttpStatus } from '@platform/middlewares/error-to-http.mapper'
import { QueryStoreUnavailableException } from '@sql-diagnostics/application/exceptions/query-store-unavailable.exception'
import { QueryStoreActualStateList } from '@sql-diagnostics/domain/schemas/query-store-options'
import { describe, expect, it } from 'vitest'

describe('QueryStoreUnavailableException', () => {
  it('exposes the shared metadata and maps to 409 via the adapter mapper', () => {
    const error = new QueryStoreUnavailableException('missing_configuration')

    expect(error).toMatchObject({
      type: 'QueryStoreUnavailableException',
      errorCode: 6000,
    })
    expect(toHttpStatus(error)).toBe(409)
  })

  it('explains a missing configuration', () => {
    const error = new QueryStoreUnavailableException('missing_configuration')

    expect(error.detail).toContain('configuración')
  })

  it('distinguishes OFF from ERROR', () => {
    const off = new QueryStoreUnavailableException(QueryStoreActualStateList.OFF)
    const failure = new QueryStoreUnavailableException(QueryStoreActualStateList.ERROR)

    expect(off.detail).toContain('desactivado')
    expect(failure.detail).toContain('error')
    expect(off.detail).not.toBe(failure.detail)
  })

  it('falls back for an unknown engine state', () => {
    const error = new QueryStoreUnavailableException('NEW_ENGINE_STATE')

    expect(error.detail).toContain('NEW_ENGINE_STATE')
  })
})
