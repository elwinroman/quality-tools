import axios, { AxiosError, AxiosRequestConfig } from 'axios'

import { API_URL } from '@/enviroment/enviroment'
import { isAuthTokenError } from '@/utilities/api-error.util'
import { isJwtExpiring } from '@/utilities/jwt.util'
import { getAccessToken, getClearSession, setAccessToken } from '@/zustand/auth.store'

interface RetryAxiosRequestConfig extends AxiosRequestConfig {
  _retry?: boolean
}

// Renueva antes de que el backend rechace el token por vencimiento; absorbe requests en vuelo.
const TOKEN_EXPIRY_MARGIN_MS = 10_000

let refreshAccessTokenPromise: Promise<string> | null = null

async function refreshAccessToken(): Promise<string> {
  if (!refreshAccessTokenPromise) {
    refreshAccessTokenPromise = axios
      .post(`${API_URL}/api/v1/auth/refresh-token`, {}, { withCredentials: true })
      .then((response) => {
        const newToken = response.data.data.accessToken
        setAccessToken(newToken)

        return newToken
      })
      .finally(() => {
        refreshAccessTokenPromise = null
      })
  }

  return refreshAccessTokenPromise
}

/**
 * Crea una instancia de Axios configurada para manejar peticiones HTTP
 * tanto para endpoints públicos como privados.
 * - Acepta Bearer token cuando está presente.
 * - Refresca el token automáticamente cuando es necesario.
 */

const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
})

api.interceptors.request.use(async (config) => {
  let token = getAccessToken()

  if (token && isJwtExpiring(token, TOKEN_EXPIRY_MARGIN_MS)) {
    try {
      token = await refreshAccessToken()
    } catch {
      // Si falla el refresh proactivo se intenta con el token actual; el fallback de 401
      // mantiene la renovación o el cierre de sesión como hasta ahora.
    }
  }

  if (token) config.headers.set('Authorization', `Bearer ${token}`)

  return config
})

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryAxiosRequestConfig

    if (error.response?.status === 401 && !originalRequest._retry && !!getAccessToken() && isAuthTokenError(error)) {
      originalRequest._retry = true

      try {
        const newToken = await refreshAccessToken()

        // asegurarse que headers esté definido
        if (!originalRequest.headers) originalRequest.headers = {}

        originalRequest.headers['Authorization'] = `Bearer ${newToken}`

        return api(originalRequest)
      } catch (err) {
        // Si el refresh falla (expirado, revocado o reutilizado), la sesión local ya no sirve.
        getClearSession()

        return Promise.reject(err)
      }
    }

    return Promise.reject(error)
  },
)

export default api
