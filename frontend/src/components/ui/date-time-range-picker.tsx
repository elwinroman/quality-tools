import { format } from '@formkit/tempo'
import { CalendarDays, ChevronDown, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { type DateRange, DayPicker } from 'react-day-picker'
import { es } from 'react-day-picker/locale'

import { LOCAL_LANGUAJE } from '@/enviroment/enviroment'
import { cn } from '@/lib/utils'

import { Button } from './button'
import {
  buildIntervalTimeOptions,
  intervalGridOffsetMinutes,
  type IntervalSegment,
  snapToGridDown,
  snapToGridUp,
} from './date-time-range-picker.util'
import { Input } from './input'
import { Popover, PopoverContent, PopoverTrigger } from './popover'

export interface DateTimeRangeValue {
  /** Valor en formato `datetime-local` (hora local del navegador), inclusivo. */
  fromLocal: string
  /** Valor en formato `datetime-local` (hora local del navegador), fin exclusivo. */
  toLocal: string
}

interface DateTimeRangePickerProps {
  value: DateTimeRangeValue
  onApply: (value: DateTimeRangeValue) => void
  minDate?: Date
  maxDate?: Date
  /** Duración del intervalo en minutos; con esto las horas se eligen de la rejilla de intervalos. */
  intervalLengthMinutes?: number
  /** Tramos de intervalos cerrados disponibles (ISO UTC), para alinear la rejilla. */
  segments?: IntervalSegment[]
  disabled?: boolean
  loading?: boolean
}

const HOUR_MS = 60 * 60 * 1000

type RangePreset =
  | { key: string; label: string; kind: 'interval' }
  | { key: string; label: string; kind: 'hours'; hours: number }
  | { key: string; label: string; kind: 'full-day' }

const RANGE_PRESETS: RangePreset[] = [
  { key: 'last-interval', label: 'Último intervalo', kind: 'interval' },
  { key: 'last-hour', label: 'Última hora', kind: 'hours', hours: 1 },
  { key: 'last-24h', label: 'Últimas 24 h', kind: 'hours', hours: 24 },
  { key: 'last-day', label: 'Día completo', kind: 'full-day' },
  { key: 'last-7d', label: 'Últimos 7 días', kind: 'hours', hours: 24 * 7 },
]

function parseLocalDateTime(value: string): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function toLocalDatePart(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function toLocalTimePart(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function toLocalDateTimeString(date: Date): string {
  return `${toLocalDatePart(date)}T${toLocalTimePart(date)}`
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** Instante local del límite `time` sobre el día dado; `24:00` equivale a la medianoche siguiente. */
function toLocalBoundary(day: Date, time: string): Date {
  if (time === '24:00') return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 0, 0, 0, 0)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours || 0, minutes || 0, 0, 0)
}

function formatDisplay(value: string): string {
  const date = parseLocalDateTime(value)
  return date ? format(date, 'DD/MM/YYYY HH:mm', LOCAL_LANGUAJE) : '—'
}

function formatEndDisplay(value: string): string {
  const date = parseLocalDateTime(value)
  if (!date) return '—'
  if (date.getHours() === 0 && date.getMinutes() === 0) {
    const previous = new Date(date.getTime() - 1)
    return `${format(previous, 'DD/MM/YYYY', LOCAL_LANGUAJE)} 24:00`
  }
  return format(date, 'DD/MM/YYYY HH:mm', LOCAL_LANGUAJE)
}

function formatDay(date: Date | undefined): string {
  return date ? format(date, 'DD/MM/YYYY', LOCAL_LANGUAJE) : '—'
}

/** Filtra horas por hora (p. ej. `14`) o por minuto (p. ej. `30`), o por prefijo con `:`. */
function matchesTime(time: string, query: string): boolean {
  const term = query.trim()
  if (!term) return true
  if (term.includes(':')) return time.startsWith(term)

  const [hour, minute] = time.split(':')
  const hourNumber = Number(hour)
  if (String(hourNumber).startsWith(term) || hour.startsWith(term)) return true
  return minute === term.padStart(2, '0')
}

/**
 * Selector profesional de rango fecha-hora: atajos relativos, calendario de
 * rango en popover (react-day-picker en español) y selección de hora alineada
 * a los intervalos de Query Store con búsqueda rápida. El valor devuelto usa
 * hora local con fin exclusivo (`toLocal`).
 */
export function DateTimeRangePicker({
  value,
  onApply,
  minDate,
  maxDate,
  intervalLengthMinutes,
  segments,
  disabled,
  loading,
}: DateTimeRangePickerProps) {
  const [open, setOpen] = useState(false)
  const [draftRange, setDraftRange] = useState<DateRange | undefined>(undefined)
  const [fromTime, setFromTime] = useState('00:00')
  const [toTime, setToTime] = useState('24:00')
  const [activeTimeField, setActiveTimeField] = useState<'from' | 'to' | null>(null)
  const [timeSearch, setTimeSearch] = useState('')

  const intervalMode = Boolean(intervalLengthMinutes && intervalLengthMinutes > 0)
  const gridOffset = useMemo(
    () => (intervalMode ? intervalGridOffsetMinutes(segments ?? [], intervalLengthMinutes!) : 0),
    [intervalMode, segments, intervalLengthMinutes],
  )
  const timeOptions = useMemo(
    () => (intervalMode ? buildIntervalTimeOptions(intervalLengthMinutes!, gridOffset) : { starts: [], ends: [] }),
    [intervalMode, intervalLengthMinutes, gridOffset],
  )

  useEffect(() => {
    if (!open) return

    const from = parseLocalDateTime(value.fromLocal)
    const to = parseLocalDateTime(value.toLocal)

    let nextFromDay: Date | undefined
    let nextToDay: Date | undefined
    let nextFromTime = '00:00'
    let nextToTime = '24:00'

    if (from) {
      nextFromDay = startOfLocalDay(from)
      nextFromTime = toLocalTimePart(from)
    }
    if (to) {
      const isMidnight = to.getHours() === 0 && to.getMinutes() === 0
      nextToDay = startOfLocalDay(isMidnight ? new Date(to.getTime() - 1) : to)
      nextToTime = isMidnight ? '24:00' : toLocalTimePart(to)
    }

    setDraftRange(nextFromDay ? { from: nextFromDay, to: nextToDay ?? nextFromDay } : undefined)
    setFromTime(nextFromTime)
    setToTime(nextToTime)
  }, [open, value.fromLocal, value.toLocal])

  useEffect(() => {
    if (!intervalMode) return
    if (timeOptions.starts.length > 0 && !timeOptions.starts.includes(fromTime)) setFromTime(timeOptions.starts[0])
    if (timeOptions.ends.length > 0 && !timeOptions.ends.includes(toTime)) setToTime(timeOptions.ends[timeOptions.ends.length - 1])
  }, [intervalMode, timeOptions, fromTime, toTime])

  const disabledDays = useMemo(() => {
    const matchers = []

    // Los límites llegan como instantes UTC; el calendario navega días locales.
    // Se habilita el día local completo que contiene cada límite y el backend ajusta
    // la ventana hacia dentro a los intervalos cerrados reales.
    if (minDate) {
      matchers.push({ before: new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate()) })
    }
    if (maxDate) {
      matchers.push({ after: new Date(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate(), 23, 59, 59, 999) })
    }

    return matchers
  }, [minDate, maxDate])

  const fromBoundary = draftRange?.from ? toLocalBoundary(draftRange.from, fromTime) : null
  const toBoundary = draftRange?.to ? toLocalBoundary(draftRange.to, toTime) : null
  const hasInvalidOrder = Boolean(fromBoundary && toBoundary && fromBoundary.getTime() >= toBoundary.getTime())
  const hasValidTimes = !intervalMode || Boolean(timeOptions.starts.includes(fromTime) && timeOptions.ends.includes(toTime))
  const canApply = Boolean(fromBoundary && toBoundary && !hasInvalidOrder && hasValidTimes)
  const missingIntervalOptions = intervalMode && (timeOptions.starts.length === 0 || timeOptions.ends.length === 0)

  const handleSelect = (range: DateRange | undefined) => {
    if (!range?.from) {
      setDraftRange(undefined)
      return
    }
    setDraftRange({ from: startOfLocalDay(range.from), to: startOfLocalDay(range.to ?? range.from) })
  }

  const setRangeFromBoundaries = (startMs: number, endMs: number) => {
    if (startMs >= endMs) return

    const startDate = new Date(startMs)
    const endDate = new Date(endMs)
    const endIsMidnight = endDate.getHours() === 0 && endDate.getMinutes() === 0

    setDraftRange({
      from: startOfLocalDay(startDate),
      to: startOfLocalDay(endIsMidnight ? new Date(endMs - 1) : endDate),
    })
    setFromTime(toLocalTimePart(startDate))
    setToTime(endIsMidnight ? '24:00' : toLocalTimePart(endDate))
    setActiveTimeField(null)
  }

  const applyFullDayPreset = () => {
    const reference = maxDate ?? new Date()
    const day = startOfLocalDay(new Date(reference.getTime() - 1))
    const fromTimeValue = intervalMode ? (timeOptions.starts[0] ?? '00:00') : '00:00'
    const toTimeValue = intervalMode ? (timeOptions.ends[timeOptions.ends.length - 1] ?? '24:00') : '24:00'

    setDraftRange({ from: day, to: day })
    setFromTime(fromTimeValue)
    setToTime(toTimeValue)
    setActiveTimeField(null)
  }

  const applyPreset = (preset: RangePreset) => {
    const now = new Date()
    const endTarget = Math.min(maxDate ? maxDate.getTime() : now.getTime(), now.getTime())

    if (preset.kind === 'full-day') {
      applyFullDayPreset()
      return
    }

    if (preset.kind === 'interval') {
      if (!intervalMode) return
      const endBoundary = snapToGridDown(endTarget, intervalLengthMinutes!, gridOffset)
      const startBoundary = endBoundary - intervalLengthMinutes! * 60_000
      if (minDate && startBoundary < minDate.getTime()) return
      setRangeFromBoundaries(startBoundary, endBoundary)
      return
    }

    const startTarget = Math.max(endTarget - preset.hours * HOUR_MS, minDate ? minDate.getTime() : Number.NEGATIVE_INFINITY)

    if (intervalMode) {
      const endBoundary = snapToGridDown(endTarget, intervalLengthMinutes!, gridOffset)
      const startBoundary = snapToGridUp(startTarget, intervalLengthMinutes!, gridOffset)
      setRangeFromBoundaries(startBoundary, endBoundary)
      return
    }

    const end = maxDate && maxDate.getTime() < now.getTime() ? maxDate : now
    const rawStart = new Date(end.getTime() - preset.hours * HOUR_MS)
    const start = minDate && rawStart.getTime() < minDate.getTime() ? minDate : rawStart
    setRangeFromBoundaries(start.getTime(), end.getTime())
  }

  const openTimeField = (field: 'from' | 'to') => {
    setActiveTimeField((current) => (current === field ? null : field))
    setTimeSearch('')
  }

  const selectTime = (time: string) => {
    if (activeTimeField === 'from') setFromTime(time)
    if (activeTimeField === 'to') setToTime(time)
    setActiveTimeField(null)
    setTimeSearch('')
  }

  const filteredTimes = useMemo(() => {
    if (!activeTimeField) return []
    const times = activeTimeField === 'from' ? timeOptions.starts : timeOptions.ends
    return times.filter((time) => matchesTime(time, timeSearch))
  }, [activeTimeField, timeOptions, timeSearch])

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      if (filteredTimes.length > 0) selectTime(filteredTimes[0])
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setActiveTimeField(null)
      setTimeSearch('')
    }
  }

  const handleApply = () => {
    if (!fromBoundary || !toBoundary || !canApply) return
    onApply({ fromLocal: toLocalDateTimeString(fromBoundary), toLocal: toLocalDateTimeString(toBoundary) })
    setOpen(false)
  }

  const hasValue = Boolean(value.fromLocal && value.toLocal)

  const timeFieldClassName = (active: boolean) =>
    cn(
      'border-border bg-background-paper text-primary hover:border-primary/40 inline-flex h-8 w-full items-center justify-between rounded-sm border px-2 text-xs tabular-nums transition-colors disabled:opacity-50',
      active && 'border-primary',
    )

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setActiveTimeField(null)
          setTimeSearch('')
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className="h-9 max-w-full min-w-72 justify-start gap-2 px-3 text-xs font-normal sm:min-w-[22rem]"
          aria-label="Seleccionar rango de tiempo"
        >
          <CalendarDays size={14} className="text-secondary shrink-0" />
          {hasValue ? (
            <span className="flex min-w-0 items-center gap-1.5 text-xs">
              <span className="text-secondary shrink-0">Desde</span>
              <span className="text-primary truncate tabular-nums">{formatDisplay(value.fromLocal)}</span>
              <span className="text-secondary shrink-0">→</span>
              <span className="text-secondary shrink-0">Hasta</span>
              <span className="text-primary truncate tabular-nums">{formatEndDisplay(value.toLocal)}</span>
            </span>
          ) : (
            <span className="text-secondary truncate text-xs">Seleccionar rango</span>
          )}
          <ChevronDown size={14} className="text-secondary ml-auto shrink-0" />
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className="bg-background-card w-[280px] max-w-[calc(100vw-2rem)] overflow-auto p-0">
        <div className="flex flex-col">
          <div className="border-border flex flex-col gap-0.5 border-b px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-primary text-xs font-medium">Rango de tiempo</span>
              <span className="text-secondary text-[10px] tabular-nums">
                {formatDay(draftRange?.from)} · {formatDay(draftRange?.to)}
              </span>
            </div>
            <span className="text-secondary text-[10px]">
              {intervalMode ? `Hora local · intervalos de ${intervalLengthMinutes} min` : 'Hora local del navegador'}
            </span>
          </div>

          <div className="px-3 pt-2.5">
            <select
              value=""
              onChange={(event) => {
                const preset = RANGE_PRESETS.find((item) => item.key === event.target.value)
                if (preset) applyPreset(preset)
              }}
              aria-label="Rango rápido"
              className="border-border bg-background-paper text-primary focus-visible:ring-ring h-8 w-full rounded-sm border px-2 text-xs focus-visible:ring-2 focus-visible:outline-hidden"
            >
              <option value="">Rango rápido…</option>
              {RANGE_PRESETS.filter((preset) => preset.kind !== 'interval' || intervalMode).map((preset) => (
                <option key={preset.key} value={preset.key}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-center px-2 py-1.5">
            <DayPicker
              mode="range"
              locale={es}
              selected={draftRange}
              onSelect={handleSelect}
              numberOfMonths={1}
              defaultMonth={draftRange?.from ?? parseLocalDateTime(value.fromLocal) ?? undefined}
              disabled={disabledDays}
            />
          </div>

          <div className="border-border flex flex-col gap-3 border-t p-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-secondary text-[11px]">Desde</span>
                {intervalMode ? (
                  <button
                    type="button"
                    onClick={() => openTimeField('from')}
                    disabled={timeOptions.starts.length === 0}
                    aria-label="Hora de inicio"
                    aria-expanded={activeTimeField === 'from'}
                    className={timeFieldClassName(activeTimeField === 'from')}
                  >
                    {fromTime || '—'}
                    <ChevronDown size={12} className="text-secondary opacity-60" />
                  </button>
                ) : (
                  <Input
                    type="time"
                    value={fromTime}
                    onChange={(event) => setFromTime(event.target.value)}
                    className="h-8 w-full text-xs"
                    aria-label="Hora de inicio"
                  />
                )}
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-secondary text-[11px]">Hasta</span>
                {intervalMode ? (
                  <button
                    type="button"
                    onClick={() => openTimeField('to')}
                    disabled={timeOptions.ends.length === 0}
                    aria-label="Hora de fin"
                    aria-expanded={activeTimeField === 'to'}
                    className={timeFieldClassName(activeTimeField === 'to')}
                  >
                    {toTime || '—'}
                    <ChevronDown size={12} className="text-secondary opacity-60" />
                  </button>
                ) : (
                  <Input
                    type="time"
                    value={toTime}
                    onChange={(event) => setToTime(event.target.value)}
                    className="h-8 w-full text-xs"
                    aria-label="Hora de fin"
                  />
                )}
              </div>
            </div>

            {intervalMode && activeTimeField && (
              <div className="border-border bg-background-paper rounded-sm border">
                <div className="border-border flex items-center gap-2 border-b px-2">
                  <Search size={12} className="text-secondary shrink-0" />
                  <input
                    autoFocus
                    value={timeSearch}
                    onChange={(event) => setTimeSearch(event.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="Buscar hora (p. ej. 14:30)"
                    aria-label="Buscar hora"
                    className="text-primary placeholder:text-muted h-8 w-full bg-transparent text-xs outline-hidden"
                  />
                </div>
                <ul
                  className="max-h-44 overflow-y-auto p-1"
                  role="listbox"
                  aria-label={activeTimeField === 'from' ? 'Horas de inicio' : 'Horas de fin'}
                >
                  {filteredTimes.map((time) => {
                    const selected = (activeTimeField === 'from' ? fromTime : toTime) === time
                    return (
                      <li key={time}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => selectTime(time)}
                          className={cn(
                            'hover:bg-action-hover w-full rounded-sm px-2 py-1 text-left text-xs tabular-nums transition-colors',
                            selected ? 'bg-action-hover text-primary font-medium' : 'text-secondary',
                          )}
                        >
                          {time}
                        </button>
                      </li>
                    )
                  })}
                  {filteredTimes.length === 0 && <li className="text-secondary px-2 py-1 text-xs">Sin coincidencias</li>}
                </ul>
              </div>
            )}

            {missingIntervalOptions ? (
              <span className="text-destructive text-[11px]">Sin intervalos disponibles para la fecha seleccionada.</span>
            ) : (
              hasInvalidOrder && <span className="text-destructive text-[11px]">La fecha de inicio debe ser anterior.</span>
            )}

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" size="sm" onClick={handleApply} disabled={!canApply || loading}>
                Aplicar
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
