import { QueryStoreRangeException } from '@sql-diagnostics/application/exceptions/query-store-range.exception'
import { QueryStoreRangeResolver } from '@sql-diagnostics/application/query-store-range.resolver'
import {
  QueryStoreActualStateList,
  QueryStoreCaptureModeList,
  QueryStoreDesiredStateList,
  type QueryStoreRuntimeInterval,
} from '@sql-diagnostics/domain/schemas/query-store-options'
import { QueryStoreOptionsSnapshot } from '@sql-diagnostics/domain/value-objects/query-store-options-snapshot'
import { describe, expect, it } from 'vitest'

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

function interval(id: number, start: string, end: string): QueryStoreRuntimeInterval {
  return { id, startUtc: new Date(start), endUtc: new Date(end) }
}

function snapshotWithSegments(segments: QueryStoreRuntimeInterval[][]): QueryStoreOptionsSnapshot {
  return QueryStoreOptionsSnapshot.create(
    {
      observedAtUtc: new Date('2026-10-01T00:00:00.000Z'),
      consistency: 'best_effort',
      queryStoreConfiguration: CONFIGURATION,
      intervalLengthMinutes: 60,
      availability: { oldestIntervalStartUtc: null, newestClosedIntervalEndUtc: null, openInterval: null, inMemoryBacklog: false },
      gaps: [],
    },
    segments,
  )
}

const CONTIGUOUS = snapshotWithSegments([
  [
    interval(1, '2026-09-22T00:00:00.000Z', '2026-09-22T01:00:00.000Z'),
    interval(2, '2026-09-22T01:00:00.000Z', '2026-09-22T02:00:00.000Z'),
    interval(3, '2026-09-22T02:00:00.000Z', '2026-09-22T03:00:00.000Z'),
    interval(4, '2026-09-22T03:00:00.000Z', '2026-09-22T04:00:00.000Z'),
  ],
])

describe('QueryStoreRangeResolver', () => {
  const resolver = new QueryStoreRangeResolver()

  it('debería devolver un rango efectivo completo cuando la solicitud está alineada', () => {
    const requested = resolver.snapshotAndValidate({
      fromUtc: new Date('2026-09-22T01:00:00.000Z'),
      toUtcExclusive: new Date('2026-09-22T03:00:00.000Z'),
    })

    expect(resolver.resolve(requested, CONTIGUOUS)).toEqual({
      effectiveRanges: [{ fromUtc: new Date('2026-09-22T01:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T03:00:00.000Z') }],
      missingRanges: [],
    })
  })

  it('debería ajustar hacia dentro y reportar los bordes sin cobertura', () => {
    const requested = resolver.snapshotAndValidate({
      fromUtc: new Date('2026-09-22T00:15:00.000Z'),
      toUtcExclusive: new Date('2026-09-22T03:45:00.000Z'),
    })

    expect(resolver.resolve(requested, CONTIGUOUS)).toEqual({
      effectiveRanges: [{ fromUtc: new Date('2026-09-22T01:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T03:00:00.000Z') }],
      missingRanges: [
        { fromUtc: new Date('2026-09-22T00:15:00.000Z'), toUtcExclusive: new Date('2026-09-22T01:00:00.000Z') },
        { fromUtc: new Date('2026-09-22T03:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T03:45:00.000Z') },
      ],
    })
  })

  it('debería separar dos rangos efectivos cuando la solicitud cruza un hueco', () => {
    const separated = snapshotWithSegments([
      [interval(1, '2026-09-22T00:00:00.000Z', '2026-09-22T01:00:00.000Z')],
      [interval(2, '2026-09-22T02:00:00.000Z', '2026-09-22T03:00:00.000Z')],
    ])
    const requested = resolver.snapshotAndValidate({
      fromUtc: new Date('2026-09-22T00:00:00.000Z'),
      toUtcExclusive: new Date('2026-09-22T03:00:00.000Z'),
    })

    expect(resolver.resolve(requested, separated)).toEqual({
      effectiveRanges: [
        { fromUtc: new Date('2026-09-22T00:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T01:00:00.000Z') },
        { fromUtc: new Date('2026-09-22T02:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T03:00:00.000Z') },
      ],
      missingRanges: [{ fromUtc: new Date('2026-09-22T01:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T02:00:00.000Z') }],
    })
  })

  it('debería reportar toda la solicitud como faltante cuando queda fuera de la disponibilidad', () => {
    const requested = resolver.snapshotAndValidate({
      fromUtc: new Date('2026-09-22T05:00:00.000Z'),
      toUtcExclusive: new Date('2026-09-22T06:00:00.000Z'),
    })

    expect(resolver.resolve(requested, CONTIGUOUS)).toEqual({
      effectiveRanges: [],
      missingRanges: [{ fromUtc: new Date('2026-09-22T05:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T06:00:00.000Z') }],
    })
  })

  it('debería rechazar un rango inválido o un snapshot no confiable', () => {
    expect(() =>
      resolver.snapshotAndValidate({ fromUtc: new Date('2026-09-22T03:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T03:00:00.000Z') }),
    ).toThrowError(QueryStoreRangeException)

    const requested = resolver.snapshotAndValidate({
      fromUtc: new Date('2026-09-22T01:00:00.000Z'),
      toUtcExclusive: new Date('2026-09-22T02:00:00.000Z'),
    })
    const forged = CONTIGUOUS.options as unknown as QueryStoreOptionsSnapshot

    expect(() => resolver.resolve(requested, forged)).toThrowError(QueryStoreRangeException)
  })
})
