import type { QueryStoreRuntimeInterval, UtcRange } from '@sql-diagnostics/domain/schemas/query-store-options'
import { QueryStoreOptionsSnapshot } from '@sql-diagnostics/domain/value-objects/query-store-options-snapshot'

import { QueryStoreRangeException } from './exceptions/query-store-range.exception'

export interface ResolvedQueryStoreRanges {
  /** Sub-rangos contiguos alineados a intervalos reales, ordenados. */
  effectiveRanges: UtcRange[]
  /** Complemento de los sub-rangos efectivos dentro del rango solicitado, ordenado. */
  missingRanges: UtcRange[]
}

export class QueryStoreRangeResolver {
  snapshotAndValidate(requestedRange: UtcRange): UtcRange {
    const fromTime = requestedRange.fromUtc instanceof Date ? requestedRange.fromUtc.getTime() : Number.NaN
    const toTime = requestedRange.toUtcExclusive instanceof Date ? requestedRange.toUtcExclusive.getTime() : Number.NaN
    if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || fromTime >= toTime) {
      throw new QueryStoreRangeException('invalid_range')
    }
    return { fromUtc: new Date(fromTime), toUtcExclusive: new Date(toTime) }
  }

  resolve(requestedRange: UtcRange, snapshot: QueryStoreOptionsSnapshot): ResolvedQueryStoreRanges {
    // Sólo el snapshot confiable conserva los intervalos exactos validados; un DTO plano no puede aportarlos.
    if (!QueryStoreOptionsSnapshot.isTrusted(snapshot)) {
      throw new QueryStoreRangeException('untrusted_options')
    }

    const requestedFrom = requestedRange.fromUtc.getTime()
    const requestedTo = requestedRange.toUtcExclusive.getTime()

    // Se seleccionan intervalos completos contenidos en el request y se agrupan corridas contiguas.
    const containedIntervals = snapshot
      .copyExactIntervalSegments()
      .flat()
      .map(interval => this.toTimestamps(interval))
      .filter(interval => interval.start >= requestedFrom && interval.end <= requestedTo)
      .sort((left, right) => left.start - right.start || left.end - right.end)

    const effectiveBounds: Array<{ start: number; end: number }> = []
    for (const interval of containedIntervals) {
      const current = effectiveBounds[effectiveBounds.length - 1]
      if (current && interval.start === current.end) current.end = interval.end
      else effectiveBounds.push({ start: interval.start, end: interval.end })
    }

    const missingBounds: Array<{ start: number; end: number }> = []
    let cursor = requestedFrom
    for (const range of effectiveBounds) {
      if (range.start > cursor) missingBounds.push({ start: cursor, end: range.start })
      cursor = range.end
    }
    if (cursor < requestedTo) missingBounds.push({ start: cursor, end: requestedTo })

    return {
      effectiveRanges: effectiveBounds.map(range => this.toRange(range.start, range.end)),
      missingRanges: missingBounds.map(range => this.toRange(range.start, range.end)),
    }
  }

  private toTimestamps(interval: QueryStoreRuntimeInterval): { start: number; end: number } {
    return { start: interval.startUtc.getTime(), end: interval.endUtc.getTime() }
  }

  private toRange(start: number, end: number): UtcRange {
    return { fromUtc: new Date(start), toUtcExclusive: new Date(end) }
  }
}
