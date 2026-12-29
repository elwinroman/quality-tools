import { AsyncLocalStorage } from 'node:async_hooks'

import type { LoggerAuthContext, LoggerContextUpdate, LoggerSourceContext } from '@platform/logging/logger-context.port'
import type { StoreCredentials } from '@shared/domain/store'
import type { Request } from 'express'

/** Identidad autenticada de la request; la escribe auth al validar el token. */
export interface RequestIdentity {
  userId: number
  sessionId?: string
}

/**
 * Contexto técnico por request. Es el único `AsyncLocalStorage` de la aplicación:
 * Express abre el contexto y cada capa consume su slice (identidad, logging, Sentry).
 */
export interface RequestContext extends LoggerContextUpdate {
  correlationId: string
  source: LoggerSourceContext
  auth: LoggerAuthContext
  request: Request
  identity?: RequestIdentity
  /** Credenciales del store activo; las resuelve y guarda auth durante la autenticación. */
  store?: StoreCredentials
}

const requestContextStorage = new AsyncLocalStorage<RequestContext>()

export function runWithRequestContext(context: RequestContext, callback: () => void): void {
  requestContextStorage.run(context, callback)
}

export function updateRequestContext(patch: Partial<RequestContext>): void {
  const currentContext = requestContextStorage.getStore()

  if (!currentContext) throw new Error('[context] No hay contexto de request activo. Usa el middleware inicial para crear uno.')

  // Se muta el objeto compartido de la request: `enterWith` con un objeto nuevo
  // no propaga la actualización al caller después de un `await` (otro contexto async).
  Object.assign(currentContext, patch)
}

export function getRequestContext(): RequestContext | undefined {
  return requestContextStorage.getStore()
}
