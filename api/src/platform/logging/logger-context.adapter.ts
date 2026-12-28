import { updateRequestContext } from '@platform/context'
import { LoggerContext, LoggerContextUpdate } from '@platform/logging/logger-context.port'

/**
 * Adapter del puerto LoggerContext.
 * La aplicacion solo actualiza contexto; no conoce AsyncLocalStorage ni Express.
 */
export class LoggerContextAdapter implements LoggerContext {
  set(context: LoggerContextUpdate): void {
    updateRequestContext(context)
  }
}

export const loggerContext = new LoggerContextAdapter()
