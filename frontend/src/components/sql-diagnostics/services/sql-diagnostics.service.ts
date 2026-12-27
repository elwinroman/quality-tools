import api from '@/interceptors/auth-token.interceptor'
import type { AxiosCall } from '@/models'
import { loadAbort } from '@/utilities'

import type {
  ObjectQueriesApiResponse,
  ObjectQueriesResponse,
  QueryStoreOptions,
  QueryStoreOptionsApiResponse,
} from '../models/sql-diagnostics.models'

export const getQueryStoreOptionsService = (): AxiosCall<QueryStoreOptions> => {
  const controller = loadAbort()

  const call = api
    .get<QueryStoreOptionsApiResponse>('/sql-diagnostics/query-store/options', { signal: controller.signal })
    .then((response) => ({ ...response, data: response.data.data }))

  return { call, controller }
}

export interface ObjectQueriesParams {
  objectId: number
  fromUtc: string
  toUtc: string
}

export const getObjectQueriesService = (params: ObjectQueriesParams): AxiosCall<ObjectQueriesResponse> => {
  const controller = loadAbort()

  const call = api
    .get<ObjectQueriesApiResponse>('/sql-diagnostics/query-store/object-queries', {
      params,
      signal: controller.signal,
    })
    .then((response) => ({ ...response, data: response.data.data }))

  return { call, controller }
}
