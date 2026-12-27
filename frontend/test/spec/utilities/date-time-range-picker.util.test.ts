import { describe, expect, it } from 'vitest'

import {
  buildIntervalTimeOptions,
  intervalGridOffsetMinutes,
  snapToGridDown,
  snapToGridUp,
} from '@/components/ui/date-time-range-picker.util'

describe('date-time-range-picker.util', () => {
  it('debería generar todas las horas del día alineadas al intervalo de 15 min', () => {
    const options = buildIntervalTimeOptions(15)

    expect(options.starts).toHaveLength(96)
    expect(options.starts.slice(0, 4)).toEqual(['00:00', '00:15', '00:30', '00:45'])
    expect(options.starts[options.starts.length - 1]).toBe('23:45')
    expect(options.ends[0]).toBe('00:15')
    expect(options.ends[options.ends.length - 1]).toBe('24:00')
  })

  it('debería alinear la rejilla al desfase real de los intervalos', () => {
    const options = buildIntervalTimeOptions(60, 30)

    expect(options.starts[0]).toBe('00:30')
    expect(options.starts[options.starts.length - 1]).toBe('23:30')
    expect(options.ends[0]).toBe('01:30')
    expect(options.ends[options.ends.length - 1]).toBe('23:30')
  })

  it('debería derivar el desfase de la rejilla del primer tramo', () => {
    const segment = {
      fromUtc: new Date(2026, 8, 22, 10, 30, 0, 0).toISOString(),
      toUtcExclusive: new Date(2026, 8, 22, 11, 30, 0, 0).toISOString(),
      intervalCount: 1,
    }

    expect(intervalGridOffsetMinutes([segment], 60)).toBe(30)
    expect(intervalGridOffsetMinutes([], 60)).toBe(0)
  })

  it('debería ajustar un instante al límite de rejilla anterior o posterior', () => {
    const instant = new Date(2026, 8, 22, 14, 37, 0, 0)

    expect(new Date(snapToGridDown(instant.getTime(), 15, 0))).toEqual(new Date(2026, 8, 22, 14, 30, 0, 0))
    expect(new Date(snapToGridUp(instant.getTime(), 15, 0))).toEqual(new Date(2026, 8, 22, 14, 45, 0, 0))

    const exact = new Date(2026, 8, 22, 14, 30, 0, 0)
    expect(new Date(snapToGridDown(exact.getTime(), 15, 0))).toEqual(exact)
    expect(new Date(snapToGridUp(exact.getTime(), 15, 0))).toEqual(exact)
  })
})
