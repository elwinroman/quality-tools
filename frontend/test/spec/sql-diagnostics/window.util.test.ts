import { describe, expect, it } from 'vitest'

import {
  countIntervals,
  formatMilliseconds,
  formatNumber,
  fromLocalDateTimeInput,
  toLocalDateTimeInput,
  toLocalFullDayRange,
} from '@/components/sql-diagnostics/utilities/window.util'

describe('window.util', () => {
  it('debería contar los intervalos contenidos en los rangos efectivos', () => {
    const ranges = [
      { fromUtc: '2026-09-22T00:00:00.000Z', toUtcExclusive: '2026-09-22T02:00:00.000Z' },
      { fromUtc: '2026-09-22T03:00:00.000Z', toUtcExclusive: '2026-09-22T04:00:00.000Z' },
    ]

    expect(countIntervals(ranges, 60)).toBe(3)
    expect(countIntervals(ranges, 30)).toBe(6)
    expect(countIntervals([], 60)).toBe(0)
  })

  it('debería convertir entre ISO UTC y valor local datetime-local sin perder el minuto', () => {
    const iso = '2026-09-22T13:30:00.000Z'

    expect(fromLocalDateTimeInput(toLocalDateTimeInput(iso))).toBe(iso)
  })

  it('debería devolver null para un valor local vacío o inválido', () => {
    expect(fromLocalDateTimeInput('')).toBeNull()
    expect(fromLocalDateTimeInput('no-es-fecha')).toBeNull()
  })

  it('debería devolver un día completo local con fin exclusivo para el último instante cubierto', () => {
    const midday = new Date(2026, 8, 22, 13, 30, 0, 0)

    expect(toLocalFullDayRange(midday.toISOString())).toEqual({
      fromLocal: '2026-09-22T00:00',
      toLocal: '2026-09-23T00:00',
    })
  })

  it('debería tomar el día anterior cuando el límite cae exactamente en medianoche local', () => {
    const localMidnight = new Date(2026, 8, 23, 0, 0, 0, 0)

    expect(toLocalFullDayRange(localMidnight.toISOString())).toEqual({
      fromLocal: '2026-09-22T00:00',
      toLocal: '2026-09-23T00:00',
    })
  })

  it('debería formatear números con espacio de miles y punto decimal', () => {
    expect(formatNumber(36662.5)).toBe('36 662.5')
    expect(formatNumber(1234.5)).toBe('1 234.5')
    expect(formatNumber(null)).toBe('—')
    expect(formatMilliseconds(13662.5)).toBe('13 662.5 ms')
  })
})
