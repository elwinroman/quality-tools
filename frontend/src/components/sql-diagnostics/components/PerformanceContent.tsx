import { ArrowDown, ArrowUp, ChevronsUpDown, Info, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'

import { ThemedCircleLoader } from '@/components/loader'
import { OverviewCard } from '@/components/overview'
import { ContentTitle } from '@/components/shared'
import {
  Badge,
  Button,
  DateTimeRangePicker,
  type DateTimeRangeValue,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui'
import { cn } from '@/lib/utils'

import { useObjectQueries } from '../hooks/useObjectQueries'
import type {
  ObjectQueriesResponse,
  ObjectQueriesStatus,
  ObjectQueryPerformance,
  QueryStoreOptions,
} from '../models/sql-diagnostics.models'
import {
  countIntervals,
  formatDateTime,
  formatDuration,
  formatMilliseconds,
  formatNumber,
  sumRangeDurationMs,
} from '../utilities/window.util'
import { SqlSentenceCell } from './SqlSentenceCell'

interface Props {
  objectId: number | null
  objectLabel?: string | null
}

const STATUS_BADGE: Record<ObjectQueriesStatus, { label: string; variant: 'green' | 'yellow' | 'outline' }> = {
  complete: { label: 'Ventana completa', variant: 'green' },
  partial: { label: 'Cobertura parcial', variant: 'yellow' },
  no_data: { label: 'Sin datos', variant: 'outline' },
}

interface CoverageSlot {
  startMs: number
  endMs: number
  hasData: boolean
}

function buildCoverageSlots(result: ObjectQueriesResponse, intervalLengthMinutes: number): CoverageSlot[] {
  const from = new Date(result.requestedRange.fromUtc).getTime()
  const to = new Date(result.requestedRange.toUtcExclusive).getTime()
  const step = Math.max(1, intervalLengthMinutes) * 60_000
  const effective = result.effectiveRanges.map((range) => ({
    from: new Date(range.fromUtc).getTime(),
    to: new Date(range.toUtcExclusive).getTime(),
  }))
  const slots: CoverageSlot[] = []

  for (let start = from; start < to; start += step) {
    const end = Math.min(start + step, to)
    slots.push({
      startMs: start,
      endMs: end,
      hasData: effective.some((range) => start >= range.from && start < range.to),
    })
  }

  return slots
}

function CoverageHeatmap({ result, intervalLengthMinutes }: { result: ObjectQueriesResponse; intervalLengthMinutes: number }) {
  const slots = useMemo(() => buildCoverageSlots(result, intervalLengthMinutes), [result, intervalLengthMinutes])

  return (
    <div className="flex flex-col gap-1.5">
      <TooltipProvider delayDuration={150}>
        <div className="flex flex-wrap gap-[3px]">
          {slots.map((slot) => {
            const rangeLabel = `${formatDateTime(new Date(slot.startMs).toISOString())} – ${formatDateTime(
              new Date(slot.endMs).toISOString(),
            )}`
            const stateLabel = slot.hasData ? 'Con datos' : 'Sin datos'
            return (
              <Tooltip key={slot.startMs}>
                <TooltipTrigger asChild>
                  <span
                    aria-label={`${rangeLabel} · ${stateLabel}`}
                    className={cn(
                      'h-3 w-3 rounded-[2px] transition-colors',
                      slot.hasData ? 'bg-primary' : 'border-border bg-muted/40 border',
                    )}
                  />
                </TooltipTrigger>
                <TooltipContent side="top" className="flex flex-col gap-0.5">
                  <span className="font-mono tabular-nums">{rangeLabel}</span>
                  <span className="opacity-80">{stateLabel}</span>
                </TooltipContent>
              </Tooltip>
            )
          })}
        </div>
      </TooltipProvider>
      <div className="text-secondary flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
        <span className="inline-flex items-center gap-1">
          <span className="bg-primary inline-block h-2.5 w-2.5 rounded-[2px]" /> Con datos
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="border-border bg-muted/40 inline-block h-2.5 w-2.5 rounded-[2px] border" /> Sin datos
        </span>
        <span className="ml-auto">Cada celda = {intervalLengthMinutes} min</span>
      </div>
    </div>
  )
}

function CoverageSummary({ result, intervalLengthMinutes }: { result: ObjectQueriesResponse; intervalLengthMinutes: number }) {
  const statusBadge = STATUS_BADGE[result.status]
  const effectiveIntervals = countIntervals(result.effectiveRanges, intervalLengthMinutes)
  const missingIntervals = countIntervals(result.missingRanges, intervalLengthMinutes)
  const coveredMs = sumRangeDurationMs(result.effectiveRanges)
  const missingMs = sumRangeDurationMs(result.missingRanges)
  const hasMissing = result.missingRanges.length > 0

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
      <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
      <span className="text-primary font-medium">
        {formatNumber(effectiveIntervals)} {effectiveIntervals === 1 ? 'intervalo con datos' : 'intervalos con datos'}
      </span>
      {coveredMs > 0 && <span className="text-secondary">({formatDuration(coveredMs)})</span>}
      {hasMissing && (
        <>
          <span className="text-secondary">·</span>
          <span className="text-secondary">
            {formatNumber(missingIntervals)} sin datos ({formatDuration(missingMs)})
          </span>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[11px]">
                <Info size={13} />
                Detalle de cobertura
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(560px,calc(100vw-2rem))] p-3">
              <CoverageHeatmap result={result} intervalLengthMinutes={intervalLengthMinutes} />
            </PopoverContent>
          </Popover>
        </>
      )}
    </div>
  )
}

function MetaItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-secondary text-[10px] tracking-wide uppercase">{label}</span>
      <div className="text-primary truncate text-xs font-medium tabular-nums" title={typeof value === 'string' ? value : undefined}>
        {value}
      </div>
    </div>
  )
}

function QueryStoreOptionsSummary({ options }: { options: QueryStoreOptions }) {
  const { queryStoreConfiguration: config, availability } = options
  const intervalCount = options.selectableSegments.reduce((total, segment) => total + segment.intervalCount, 0)
  const segmentCount = options.selectableSegments.length
  const gapCount = options.gaps.length
  const rangeLabel =
    availability.oldestIntervalStartUtc && availability.newestClosedIntervalEndUtc
      ? `${formatDateTime(availability.oldestIntervalStartUtc)} – ${formatDateTime(availability.newestClosedIntervalEndUtc)}`
      : 'Sin intervalos cerrados'

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
        <MetaItem
          label="Estado"
          value={
            <Badge variant={config.actualState === 'READ_WRITE' ? 'green' : 'yellow'} className="font-semibold">
              {config.actualState}
            </Badge>
          }
        />
        <MetaItem label="Intervalo" value={`${formatNumber(config.intervalLengthMinutes)} min`} />
        <MetaItem label="Captura" value={config.queryCaptureMode} />
        <MetaItem label="Retención" value={`${formatNumber(config.staleQueryThresholdDays)} días`} />
        <MetaItem
          label="Almacenamiento"
          value={`${formatNumber(config.currentStorageSizeMb)} / ${formatNumber(config.maxStorageSizeMb)} MB`}
        />
        <MetaItem label="Volcado" value={`${formatNumber(config.flushIntervalSeconds)} s`} />
      </div>

      <div className="text-secondary flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
        <span>
          Disponible: <span className="text-primary tabular-nums">{rangeLabel}</span>
        </span>
        <span>
          Intervalos: <span className="text-primary tabular-nums">{formatNumber(intervalCount)}</span> en {segmentCount} tramo(s)
        </span>
        {gapCount > 0 && <span>· {formatNumber(gapCount)} hueco(s)</span>}
        {availability.openInterval && (
          <span>
            · En curso: {formatDateTime(availability.openInterval.startUtc)} – {formatDateTime(availability.openInterval.expectedEndUtc)}
          </span>
        )}
        {availability.inMemoryBacklog && <Badge variant="yellow">Backlog en memoria</Badge>}
        {config.readonlyReasons.length > 0 && <span className="text-destructive">Solo lectura: {config.readonlyReasons.join(', ')}</span>}
      </div>
    </div>
  )
}

type SortKey =
  | 'executionCount'
  | 'totalDurationMs'
  | 'avgDurationMs'
  | 'totalCpuMs'
  | 'avgCpuMs'
  | 'totalLogicalReads'
  | 'avgLogicalReads'
  | 'queryIdCount'
  | 'contextCount'

interface SortState {
  key: SortKey
  direction: 'asc' | 'desc'
}

const SORT_HINTS: Partial<Record<SortKey, string>> = {
  executionCount: 'Ejecuciones observadas de la sentencia',
  totalDurationMs: 'Duración total observada (ms)',
  avgDurationMs: 'Duración promedio por ejecución (ms)',
  totalCpuMs: 'CPU total observada (ms)',
  avgCpuMs: 'CPU promedio por ejecución (ms)',
  totalLogicalReads: 'Lecturas lógicas totales observadas',
  avgLogicalReads: 'Lecturas lógicas promedio por ejecución',
  queryIdCount: 'Identidades query_id distintas de la sentencia',
  contextCount: 'Contextos de ejecución distintos',
}

function SortableHead({
  label,
  sortKey,
  sort,
  onSort,
}: {
  label: string
  sortKey: SortKey
  sort: SortState
  onSort: (key: SortKey) => void
}) {
  const isActive = sort.key === sortKey
  const Icon = isActive ? (sort.direction === 'asc' ? ArrowUp : ArrowDown) : ChevronsUpDown

  return (
    <TableHead className="pr-4 text-right" aria-sort={isActive ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        title={SORT_HINTS[sortKey]}
        className={cn(
          'hover:text-primary inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide uppercase transition-colors',
          isActive ? 'text-primary' : 'text-secondary',
        )}
      >
        {label}
        <Icon size={11} className={isActive ? undefined : 'opacity-50'} />
      </button>
    </TableHead>
  )
}

function QueriesTable({ queries }: { queries: ObjectQueryPerformance[] }) {
  const [sort, setSort] = useState<SortState>({ key: 'totalDurationMs', direction: 'desc' })

  const sortedQueries = useMemo(() => {
    const factor = sort.direction === 'asc' ? 1 : -1

    return [...queries].sort((left, right) => {
      const diff = (left[sort.key] - right[sort.key]) * factor
      if (diff !== 0) return diff
      return left.queryTextId - right.queryTextId || left.queryHash.localeCompare(right.queryHash)
    })
  }, [queries, sort])

  const handleSort = (key: SortKey) => {
    setSort((current) =>
      current.key === key ? { key, direction: current.direction === 'desc' ? 'asc' : 'desc' } : { key, direction: 'desc' },
    )
  }

  return (
    <OverviewCard title="Queries internas" meta={`${queries.length} sentencia(s)`} bodyClassName="p-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">#</TableHead>
            <TableHead>Sentencia SQL</TableHead>
            <SortableHead label="Ejecuciones" sortKey="executionCount" sort={sort} onSort={handleSort} />
            <SortableHead label="Duración total" sortKey="totalDurationMs" sort={sort} onSort={handleSort} />
            <SortableHead label="Duración promedio" sortKey="avgDurationMs" sort={sort} onSort={handleSort} />
            <SortableHead label="Lecturas lógicas total" sortKey="totalLogicalReads" sort={sort} onSort={handleSort} />
            <SortableHead label="Lecturas lógicas promedio" sortKey="avgLogicalReads" sort={sort} onSort={handleSort} />
            <SortableHead label="CPU total" sortKey="totalCpuMs" sort={sort} onSort={handleSort} />
            <SortableHead label="CPU promedio" sortKey="avgCpuMs" sort={sort} onSort={handleSort} />
            <SortableHead label="Query IDs" sortKey="queryIdCount" sort={sort} onSort={handleSort} />
            <SortableHead label="Contextos" sortKey="contextCount" sort={sort} onSort={handleSort} />
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedQueries.map((query, index) => (
            <TableRow key={`${query.queryTextId}-${query.queryHash}-${index}`}>
              <TableCell className="text-secondary pr-4 align-top text-xs">{index + 1}</TableCell>
              <TableCell className="align-top">
                <SqlSentenceCell query={query} />
              </TableCell>
              <TableCell className="pr-4 text-right align-top text-xs">{formatNumber(query.executionCount)}</TableCell>
              <TableCell className="pr-4 text-right align-top text-xs">{formatMilliseconds(query.totalDurationMs)}</TableCell>
              <TableCell className="pr-4 text-right align-top text-xs">{formatMilliseconds(query.avgDurationMs)}</TableCell>
              <TableCell className="pr-4 text-right align-top text-xs">{formatNumber(query.totalLogicalReads)}</TableCell>
              <TableCell className="pr-4 text-right align-top text-xs">{formatNumber(query.avgLogicalReads)}</TableCell>
              <TableCell className="pr-4 text-right align-top text-xs">{formatMilliseconds(query.totalCpuMs)}</TableCell>
              <TableCell className="pr-4 text-right align-top text-xs">{formatMilliseconds(query.avgCpuMs)}</TableCell>
              <TableCell className="pr-4 text-right align-top text-xs">{formatNumber(query.queryIdCount)}</TableCell>
              <TableCell className="pr-4 text-right align-top text-xs">{formatNumber(query.contextCount)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </OverviewCard>
  )
}

export function PerformanceContent({ objectId, objectLabel }: Props) {
  const {
    options,
    fromLocal,
    toLocal,
    setFromLocal,
    setToLocal,
    rangeError,
    result,
    loading,
    refreshing,
    error,
    applyRange,
    refresh,
    retry,
  } = useObjectQueries(objectId)

  const handleApplyRange = (range: DateTimeRangeValue) => {
    setFromLocal(range.fromLocal)
    setToLocal(range.toLocal)
    applyRange(range.fromLocal, range.toLocal)
  }
  const availableSegmentCount = options?.selectableSegments.length ?? 0

  return (
    <div className="flex h-full flex-col gap-3 overflow-auto p-5">
      <ContentTitle>{objectLabel ? `Query Store · ${objectLabel}` : 'Query Store'}</ContentTitle>

      {/* Rango fecha-hora en hora local; el backend lo ajusta a intervalos cerrados reales */}
      <OverviewCard>
        <div className="flex flex-wrap items-center gap-2">
          <DateTimeRangePicker
            value={{ fromLocal, toLocal }}
            onApply={handleApplyRange}
            minDate={options?.availability.oldestIntervalStartUtc ? new Date(options.availability.oldestIntervalStartUtc) : undefined}
            maxDate={
              options?.availability.newestClosedIntervalEndUtc ? new Date(options.availability.newestClosedIntervalEndUtc) : undefined
            }
            intervalLengthMinutes={options?.intervalLengthMinutes}
            segments={options?.selectableSegments}
            disabled={!options || loading}
            loading={loading}
          />

          <Button
            variant="ghost"
            size="icon"
            onClick={refresh}
            disabled={refreshing || !options}
            className="h-9 w-9"
            aria-label="Actualizar"
            title="Actualizar"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : undefined} />
          </Button>

          {rangeError && <span className="text-destructive text-[11px]">{rangeError}</span>}
        </div>

        {options && <QueryStoreOptionsSummary options={options} />}
      </OverviewCard>

      {error && (
        <OverviewCard className="border-red-500/40">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-destructive text-sm font-medium">{error.title}</div>
              <div className="text-secondary text-xs">{error.detail}</div>
            </div>
            <Button variant="outline" size="sm" onClick={retry} disabled={loading}>
              Reintentar
            </Button>
          </div>
        </OverviewCard>
      )}

      {!error && loading && !result && (
        <div className="flex min-h-[240px] flex-1 items-center justify-center" role="status" aria-label="Cargando queries del objeto">
          <ThemedCircleLoader size={32} />
        </div>
      )}

      {!error && options && availableSegmentCount === 0 && (
        <OverviewCard>
          <p className="text-secondary text-xs">Query Store no tiene intervalos cerrados disponibles para esta base de datos.</p>
        </OverviewCard>
      )}

      {!error && result && options && (
        <OverviewCard>
          <CoverageSummary result={result} intervalLengthMinutes={options.intervalLengthMinutes} />
        </OverviewCard>
      )}

      {!error && result && options && (
        <>
          {result.items.length === 0 ? (
            <OverviewCard>
              <p className="text-secondary text-xs">No hay queries registradas para este objeto en el rango seleccionado.</p>
            </OverviewCard>
          ) : (
            <QueriesTable queries={result.items} />
          )}
        </>
      )}
    </div>
  )
}
