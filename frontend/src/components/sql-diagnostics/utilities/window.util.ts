import { format } from '@formkit/tempo'

import { LOCAL_LANGUAJE } from '@/enviroment/enviroment'

import type { UtcRange } from '../models/sql-diagnostics.models'

export function formatDateTime(iso: string): string {
  return format(new Date(iso), 'DD/MM/YYYY HH:mm', LOCAL_LANGUAJE)
}

export function formatUtcRange(range: UtcRange): string {
  return `${formatDateTime(range.fromUtc)} – ${formatDateTime(range.toUtcExclusive)}`
}

/** Convierte un ISO UTC al valor `datetime-local` (hora local del navegador). */
export function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Convierte un valor `datetime-local` (hora local) a ISO UTC; `null` si es inválido. */
export function fromLocalDateTimeInput(value: string): string | null {
  if (!value) return null

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null

  return date.toISOString()
}

/**
 * Rango `datetime-local` de un día completo local para el instante ISO dado,
 * con fin exclusivo (medianoche siguiente). Usa el último instante cubierto
 * para no saltar al día siguiente cuando el límite cae exactamente en medianoche.
 */
export function toLocalFullDayRange(iso: string): { fromLocal: string; toLocal: string } {
  const pad = (value: number) => String(value).padStart(2, '0')
  const toDatePart = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const day = new Date(new Date(iso).getTime() - 1)
  const nextDay = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)

  return { fromLocal: `${toDatePart(day)}T00:00`, toLocal: `${toDatePart(nextDay)}T00:00` }
}

/** Cuenta los intervalos contenidos en los rangos efectivos según la longitud configurada. */
export function countIntervals(ranges: UtcRange[], intervalLengthMinutes: number): number {
  const intervalMs = Math.max(1, intervalLengthMinutes) * 60_000

  return ranges.reduce((total, range) => {
    const duration = new Date(range.toUtcExclusive).getTime() - new Date(range.fromUtc).getTime()
    return total + Math.max(0, Math.round(duration / intervalMs))
  }, 0)
}

export function sumRangeDurationMs(ranges: UtcRange[]): number {
  return ranges.reduce(
    (total, range) => total + Math.max(0, new Date(range.toUtcExclusive).getTime() - new Date(range.fromUtc).getTime()),
    0,
  )
}

// Separación de miles con espacio y decimal con punto (estándar del área).
const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

/** Duración legible y compacta: segundos, minutos, horas o días. */
export function formatDuration(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)} s`

  const minutes = Math.round(ms / 60_000)
  if (minutes < 60) return `${minutes} min`

  const hours = minutes / 60
  if (hours < 48) return `${numberFormatter.format(Math.round(hours * 10) / 10)} h`

  return `${numberFormatter.format(Math.round((hours / 24) * 10) / 10)} días`
}

export function formatNumber(value: number | null): string {
  return value === null ? '—' : numberFormatter.format(value).replace(/,/g, ' ')
}

export function formatMilliseconds(value: number | null): string {
  return value === null ? '—' : `${formatNumber(value)} ms`
}
