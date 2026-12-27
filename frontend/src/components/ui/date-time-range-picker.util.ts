export interface IntervalSegment {
  fromUtc: string
  toUtcExclusive: string
  intervalCount: number
}

const MINUTE_MS = 60_000
const MINUTES_PER_DAY = 24 * 60

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function formatMinutes(totalMinutes: number): string {
  return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}`
}

/**
 * Desfase (minutos) de la rejilla de intervalos respecto a la medianoche local,
 * derivado del inicio del primer tramo cerrado. Permite alinear la lista de horas
 * con los intervalos reales incluso si la zona horaria no es de hora entera.
 */
export function intervalGridOffsetMinutes(segments: IntervalSegment[], intervalLengthMinutes: number): number {
  if (segments.length === 0 || intervalLengthMinutes <= 0) return 0
  const first = new Date(segments[0].fromUtc)
  return (first.getHours() * 60 + first.getMinutes()) % intervalLengthMinutes
}

/**
 * Horas del día alineadas a `intervalLengthMinutes` (p. ej. 15 min -> 00:00,
 * 00:15, 00:30...). `starts` son inicios de intervalo; `ends` son límites de
 * fin exclusivos, incluido `24:00` cuando la rejilla divide el día completo.
 */
export function buildIntervalTimeOptions(intervalLengthMinutes: number, offsetMinutes = 0): { starts: string[]; ends: string[] } {
  const step = Math.max(1, Math.round(intervalLengthMinutes))
  const first = ((Math.round(offsetMinutes) % step) + step) % step
  const starts: string[] = []
  const ends: string[] = []

  for (let minutes = first; minutes < MINUTES_PER_DAY; minutes += step) {
    starts.push(formatMinutes(minutes))
    const endMinutes = minutes + step
    if (endMinutes <= MINUTES_PER_DAY) {
      ends.push(endMinutes === MINUTES_PER_DAY ? '24:00' : formatMinutes(endMinutes))
    }
  }

  return { starts, ends }
}

function localDayStart(instantMs: number): number {
  const date = new Date(instantMs)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** Límite de rejilla anterior o igual al instante dado. */
export function snapToGridDown(instantMs: number, intervalLengthMinutes: number, offsetMinutes = 0): number {
  const stepMs = intervalLengthMinutes * MINUTE_MS
  const base = localDayStart(instantMs) + offsetMinutes * MINUTE_MS
  const steps = Math.floor((instantMs - base) / stepMs)
  return base + steps * stepMs
}

/** Límite de rejilla posterior o igual al instante dado. */
export function snapToGridUp(instantMs: number, intervalLengthMinutes: number, offsetMinutes = 0): number {
  const down = snapToGridDown(instantMs, intervalLengthMinutes, offsetMinutes)
  return down === instantMs ? instantMs : down + intervalLengthMinutes * MINUTE_MS
}
