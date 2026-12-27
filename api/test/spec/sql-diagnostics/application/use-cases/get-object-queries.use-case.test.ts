import { QueryStoreRangeResolver } from '@sql-diagnostics/application/query-store-range.resolver'
import { GetObjectQueriesUseCase } from '@sql-diagnostics/application/use-cases/get-object-queries.use-case'
import type { ObjectQueryPerformance } from '@sql-diagnostics/domain/object-query'
import type { ForQueryingObjectQueries } from '@sql-diagnostics/domain/ports/driven/for-querying-object-queries.port'
import {
  QueryStoreActualStateList,
  QueryStoreCaptureModeList,
  QueryStoreDesiredStateList,
} from '@sql-diagnostics/domain/schemas/query-store-options'
import { QueryStoreOptionsSnapshot } from '@sql-diagnostics/domain/value-objects/query-store-options-snapshot'
import { describe, expect, it, vi } from 'vitest'

const OBJECT_ID = 1243372440
const CONFIGURATION = {
  actualState: QueryStoreActualStateList.READ_WRITE,
  desiredState: QueryStoreDesiredStateList.READ_WRITE,
  readonlyReason: 0,
  readonlyReasons: [],
  intervalLengthMinutes: 60,
  staleQueryThresholdDays: 30,
  queryCaptureMode: QueryStoreCaptureModeList.AUTO,
  sizeBasedCleanupMode: 'AUTO',
  waitStatsCaptureMode: 'ON',
  currentStorageSizeMb: 10,
  maxStorageSizeMb: 100,
  flushIntervalSeconds: 900,
}

const SNAPSHOT = QueryStoreOptionsSnapshot.create(
  {
    observedAtUtc: new Date('2026-09-22T04:00:00.000Z'),
    consistency: 'best_effort',
    queryStoreConfiguration: CONFIGURATION,
    intervalLengthMinutes: 60,
    availability: { oldestIntervalStartUtc: null, newestClosedIntervalEndUtc: null, openInterval: null, inMemoryBacklog: false },
    gaps: [],
  },
  [
    [
      { id: 1, startUtc: new Date('2026-09-22T00:00:00.000Z'), endUtc: new Date('2026-09-22T01:00:00.000Z') },
      { id: 2, startUtc: new Date('2026-09-22T01:00:00.000Z'), endUtc: new Date('2026-09-22T02:00:00.000Z') },
    ],
  ],
)

const QUERY_ITEM: ObjectQueryPerformance = {
  queryTextId: 412,
  queryHash: '0x991B40CC6530F11A',
  querySqlText: 'SELECT 1',
  executionCount: 10,
  queryIdCount: 1,
  contextCount: 1,
  totalLogicalReads: 100,
  totalDurationMs: 20,
  totalCpuMs: 10,
  avgLogicalReads: 10,
  avgDurationMs: 2,
  avgCpuMs: 1,
}

function createFixture() {
  const getQueryStoreOptions = vi.fn(async () => SNAPSHOT)
  const findObjectQueriesByIntervalStartWindow = vi.fn(async () => [QUERY_ITEM])
  const repository: ForQueryingObjectQueries = { findObjectQueriesByIntervalStartWindow }
  const useCase = new GetObjectQueriesUseCase({ getQueryStoreOptions }, new QueryStoreRangeResolver(), repository)

  return { useCase, getQueryStoreOptions, findObjectQueriesByIntervalStartWindow }
}

describe('GetObjectQueriesUseCase', () => {
  it('debería devolver complete con las sentencias del objeto para la ventana solicitada', async () => {
    const { useCase, findObjectQueriesByIntervalStartWindow } = createFixture()

    const response = await useCase.getObjectQueries(
      { fromUtc: new Date('2026-09-22T00:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T02:00:00.000Z') },
      OBJECT_ID,
    )

    expect(response.status).toBe('complete')
    expect(response.missingRanges).toEqual([])
    expect(response.items).toEqual([QUERY_ITEM])
    expect(findObjectQueriesByIntervalStartWindow).toHaveBeenCalledWith({
      objectId: OBJECT_ID,
      fromIntervalStartUtc: new Date('2026-09-22T00:00:00.000Z'),
      toIntervalStartUtcExclusive: new Date('2026-09-22T02:00:00.000Z'),
    })
  })

  it('debería responder no_data sin consultar el repositorio cuando la ventana no contiene intervalos', async () => {
    const { useCase, findObjectQueriesByIntervalStartWindow } = createFixture()

    const response = await useCase.getObjectQueries(
      { fromUtc: new Date('2026-09-22T03:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T04:00:00.000Z') },
      OBJECT_ID,
    )

    expect(response.status).toBe('no_data')
    expect(response.items).toEqual([])
    expect(response.missingRanges).toEqual([
      { fromUtc: new Date('2026-09-22T03:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T04:00:00.000Z') },
    ])
    expect(findObjectQueriesByIntervalStartWindow).not.toHaveBeenCalled()
  })
})
