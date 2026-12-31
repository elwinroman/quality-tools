import { isAxiosError } from 'axios'
import { OctagonAlert } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'

import { CheckSessionResponse } from '@/adapters'
import { SessionExpiredAlert } from '@/components/SessionExpiredAlert'
import useFetchAndLoad from '@/hooks/useFetchAndLoad'
import { Error500 } from '@/pages'
import { checkSessionService } from '@/services'
import { getApiErrorInfo, isDatabaseUnavailableError } from '@/utilities'
import { useAppStore, useAuthStore } from '@/zustand'

export function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const authContext = useAuthStore((state) => state.authContext)
  const errorApiConnection = useAuthStore((state) => state.errorApiConnection)
  const updateDatabase = useAuthStore((state) => state.updateDatabase)
  const { error, callEndpoint } = useFetchAndLoad<CheckSessionResponse>()
  const [sessionExpired, setSessionExpired] = useState(false)
  const [viewDefinitionError, setViewDefinitionError] = useState(false)
  const [databaseUnavailable, setDatabaseUnavailable] = useState<string | null>(null)
  const checkingSessionRef = useRef(false)

  // sincroniza la base de datos activa con la que informa el servidor
  const checkSession = useCallback(async () => {
    if (checkingSessionRef.current) return
    checkingSessionRef.current = true

    try {
      const response = await callEndpoint(checkSessionService())

      setDatabaseUnavailable(null)
      if (!response.data.statusDatabaseConn) setViewDefinitionError(true)
      if (response.data.database) updateDatabase(response.data.database)
    } catch (err: unknown) {
      console.error('Error al intentar verificar la sesión: ', err)

      // la base activa no está disponible (p. ej. en restauración): se conserva la sesión
      if (isDatabaseUnavailableError(err)) {
        const database = useAuthStore.getState().authContext?.database ?? ''
        const detail =
          getApiErrorInfo(err)?.detail ??
          `No se pudo acceder a la base de datos '${database}'. Puedes cambiar a otra base de datos desde el selector.`
        setDatabaseUnavailable(detail)
        return
      }

      setDatabaseUnavailable(null)
      if (isAxiosError(err)) {
        const { status } = err

        // solo cierra sesión si es un error 4xx
        if (status && status >= 400 && status < 500) setSessionExpired(true)
      }
    } finally {
      checkingSessionRef.current = false
    }
  }, [callEndpoint, updateDatabase])

  // verificación inicial al montar el layout y al cambiar de base de datos
  useEffect(() => {
    if (useAuthStore.getState().authContext) void checkSession()
  }, [checkSession, authContext?.database])

  // al recuperar foco o visibilidad se re-lee la base de datos activa para reflejar cambios hechos en otra pestaña
  useEffect(() => {
    const revalidateSession = () => {
      if (document.visibilityState !== 'visible') return
      if (useAppStore.getState().switchingDatabase) return
      if (!useAuthStore.getState().authContext) return

      void checkSession()
    }

    window.addEventListener('focus', revalidateSession)
    document.addEventListener('visibilitychange', revalidateSession)

    return () => {
      window.removeEventListener('focus', revalidateSession)
      document.removeEventListener('visibilitychange', revalidateSession)
    }
  }, [checkSession])

  if (!authContext) return <Navigate to="/aligment" />
  if (errorApiConnection) return <Error500 />

  //
  return (
    <>
      {sessionExpired && <SessionExpiredAlert></SessionExpiredAlert>}
      {databaseUnavailable && (
        <ErrorBanner>
          <strong>Base de datos no disponible.</strong>
          <span>{databaseUnavailable}</span>
          <button type="button" className="ml-1 underline" onClick={() => void checkSession()}>
            Reintentar
          </button>
        </ErrorBanner>
      )}
      {viewDefinitionError && (
        <ErrorBanner>
          No tienes permisos para acceder a las <strong>VIEW DEFINITIONS</strong>. Por favor, contacta con tu administrador de BD para
          solicitar el acceso necesario.
        </ErrorBanner>
      )}
      {!databaseUnavailable && error && (
        <ErrorBanner>
          <strong>{error.title}</strong>
          <span> {error.detail}</span>
        </ErrorBanner>
      )}
      {children}
    </>
  )
}

interface Props {
  children: React.ReactNode
  className?: string
}
const ErrorBanner = ({ children, className = '' }: Props) => (
  <div className="flex w-full items-center justify-center gap-2 bg-[#B71D18] px-4 py-2 text-white/90">
    <OctagonAlert size={16} className="min-h-4 min-w-4" />
    <div className={`text-sm ${className}`}>{children}</div>
  </div>
)
