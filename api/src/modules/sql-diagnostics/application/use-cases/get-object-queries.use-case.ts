import { traceOperation } from '@platform/observability/trace-operation'
import type { ForQueryingObjectQueries } from '@sql-diagnostics/domain/ports/driven/for-querying-object-queries.port'
import type { ForDiagnosingQueryStore } from '@sql-diagnostics/domain/ports/driving/for-diagnosing-query-store.port'
import type {
  ForReportingObjectQueries,
  ObjectQueriesResponse,
  ObjectQueriesStatus,
} from '@sql-diagnostics/domain/ports/driving/for-reporting-object-queries.port'
import type { QueryStoreConfiguration, UtcRange } from '@sql-diagnostics/domain/schemas/query-store-options'
import type { QueryStoreOptionsSnapshot } from '@sql-diagnostics/domain/value-objects/query-store-options-snapshot'

import type { QueryStoreRangeResolver } from '../query-store-range.resolver'

@traceOperation({ exclude: ['response', 'copyRange'] })
export class GetObjectQueriesUseCase implements ForReportingObjectQueries {
  constructor(
    private readonly queryStoreOptions: Pick<ForDiagnosingQueryStore, 'getQueryStoreOptions'>,
    private readonly rangeResolver: Pick<QueryStoreRangeResolver, 'snapshotAndValidate' | 'resolve'>,
    private readonly objectQueriesRepository: ForQueryingObjectQueries,
  ) {}

  async getObjectQueries(requestedRange: UtcRange, objectId: number): Promise<ObjectQueriesResponse> {
    const requestedRangeSnapshot = this.rangeResolver.snapshotAndValidate(requestedRange)
    const options = await this.queryStoreOptions.getQueryStoreOptions()
    const { effectiveRanges, missingRanges } = this.rangeResolver.resolve(requestedRangeSnapshot, options)

    const items = []
    for (const effectiveRange of effectiveRanges) {
      const queries = await this.objectQueriesRepository.findObjectQueriesByIntervalStartWindow({
        objectId,
        fromIntervalStartUtc: new Date(effectiveRange.fromUtc.getTime()),
        toIntervalStartUtcExclusive: new Date(effectiveRange.toUtcExclusive.getTime()),
      })
      items.push(...queries)
    }

    return this.response(requestedRangeSnapshot, effectiveRanges, missingRanges, options, items)
  }

  private response(
    requestedRange: UtcRange,
    effectiveRanges: UtcRange[],
    missingRanges: UtcRange[],
    options: QueryStoreOptionsSnapshot,
    items: ObjectQueriesResponse['items'],
  ): ObjectQueriesResponse {
    const publicOptions = options.options
    const hasData = effectiveRanges.length > 0
    const status: ObjectQueriesStatus = !hasData ? 'no_data' : missingRanges.length > 0 ? 'partial' : 'complete'

    return {
      requestedRange: this.copyRange(requestedRange),
      status,
      hasData,
      effectiveRanges: effectiveRanges.map(range => this.copyRange(range)),
      missingRanges: missingRanges.map(range => this.copyRange(range)),
      observedAtUtc: new Date(publicOptions.observedAtUtc.getTime()),
      consistency: publicOptions.consistency,
      queryStoreConfiguration: {
        ...publicOptions.queryStoreConfiguration,
        readonlyReasons: [...publicOptions.queryStoreConfiguration.readonlyReasons],
      },
      items,
    }
  }

  private copyRange(range: UtcRange): UtcRange {
    return {
      fromUtc: new Date(range.fromUtc.getTime()),
      toUtcExclusive: new Date(range.toUtcExclusive.getTime()),
    }
  }
}
