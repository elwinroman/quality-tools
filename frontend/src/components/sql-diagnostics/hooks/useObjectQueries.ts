import { useCallback, useEffect, useState } from 'react'

import useFetchAndLoad from '@/hooks/useFetchAndLoad'

import type { ObjectQueriesResponse, QueryStoreOptions, UtcRange } from '../models/sql-diagnostics.models'
import { getObjectQueriesService, getQueryStoreOptionsService } from '../services/sql-diagnostics.service'
import { fromLocalDateTimeInput, toLocalFullDayRange } from '../utilities/window.util'

interface UseObjectQueriesResult {
  options: QueryStoreOptions | null
  fromLocal: string
  toLocal: string
  setFromLocal: (value: string) => void
  setToLocal: (value: string) => void
  rangeError: string | null
  result: ObjectQueriesResponse | null
  loading: boolean
  refreshing: boolean
  error: { title: string; detail: string } | null
  applyRange: (nextFrom?: string, nextTo?: string) => void
  refresh: () => void
  retry: () => void
}

/**
 * Carga las opciones de Query Store y las sentencias internas del objeto para el
 * rango local elegido. Al montar, el rango se inicializa con el último tramo de
 * intervalos cerrados disponibles; el backend lo ajusta hacia dentro.
 */
export function useObjectQueries(objectId: number | null): UseObjectQueriesResult {
  const [options, setOptions] = useState<QueryStoreOptions | null>(null)
  const [fromLocal, setFromLocal] = useState('')
  const [toLocal, setToLocal] = useState('')
  const [rangeError, setRangeError] = useState<string | null>(null)
  const [result, setResult] = useState<ObjectQueriesResponse | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const {
    callEndpoint: callOptions,
    loading: loadingOptions,
    error: optionsError,
    cancelEndpoint: cancelOptions,
  } = useFetchAndLoad<QueryStoreOptions>()
  const {
    callEndpoint: callQueries,
    loading: loadingQueries,
    error: queriesError,
    cancelEndpoint: cancelQueries,
  } = useFetchAndLoad<ObjectQueriesResponse>()

  const fetchQueriesFor = useCallback(
    async (range: UtcRange) => {
      if (!objectId) return

      setResult(null)
      try {
        const response = await callQueries(getObjectQueriesService({ objectId, fromUtc: range.fromUtc, toUtc: range.toUtcExclusive }))
        if (response?.data) setResult(response.data)
      } catch {
        // El error queda persistido en el estado del hook de fetch.
      }
    },
    [callQueries, objectId],
  )

  const load = useCallback(async () => {
    setResult(null)
    setRangeError(null)
    try {
      const response = await callOptions(getQueryStoreOptionsService())
      const loadedOptions = response?.data
      if (!loadedOptions) return

      setOptions(loadedOptions)
      const latestSegment = loadedOptions.selectableSegments[loadedOptions.selectableSegments.length - 1]
      if (!latestSegment) {
        setFromLocal('')
        setToLocal('')
        return
      }

      const defaultDay = toLocalFullDayRange(latestSegment.toUtcExclusive)
      setFromLocal(defaultDay.fromLocal)
      setToLocal(defaultDay.toLocal)

      const fromUtc = fromLocalDateTimeInput(defaultDay.fromLocal)
      const toUtc = fromLocalDateTimeInput(defaultDay.toLocal)
      if (!fromUtc || !toUtc) return

      await fetchQueriesFor({ fromUtc, toUtcExclusive: toUtc })
    } catch {
      // El error queda persistido en el estado del hook de fetch.
    }
  }, [callOptions, fetchQueriesFor])

  useEffect(() => {
    void load()

    return () => {
      cancelOptions()
      cancelQueries()
    }
  }, [load, cancelOptions, cancelQueries])

  const applyRange = useCallback(
    (nextFrom?: string, nextTo?: string) => {
      const fromUtc = fromLocalDateTimeInput(nextFrom ?? fromLocal)
      const toUtc = fromLocalDateTimeInput(nextTo ?? toLocal)

      if (!fromUtc || !toUtc) {
        setRangeError('Indica fecha y hora de inicio y fin.')
        return
      }
      if (fromUtc >= toUtc) {
        setRangeError('La fecha de inicio debe ser anterior a la de fin.')
        return
      }

      setRangeError(null)
      void fetchQueriesFor({ fromUtc, toUtcExclusive: toUtc })
    },
    [fetchQueriesFor, fromLocal, toLocal],
  )

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      if (options) {
        const fromUtc = fromLocalDateTimeInput(fromLocal)
        const toUtc = fromLocalDateTimeInput(toLocal)
        if (fromUtc && toUtc && fromUtc < toUtc) {
          setRangeError(null)
          await fetchQueriesFor({ fromUtc, toUtcExclusive: toUtc })
          return
        }
      }
      await load()
    } finally {
      setRefreshing(false)
    }
  }, [options, fromLocal, toLocal, fetchQueriesFor, load])

  return {
    options,
    fromLocal,
    toLocal,
    setFromLocal,
    setToLocal,
    rangeError,
    result,
    loading: loadingOptions || loadingQueries,
    refreshing,
    error: optionsError ?? queriesError,
    applyRange,
    refresh: () => {
      void refresh()
    },
    retry: () => {
      if (options) applyRange()
      else void load()
    },
  }
}
