import type { CredentialOrigin } from '@shared/domain/credential-origin'

/**
 * Contexto de un error de conexión MSSQL: los hechos técnicos que detecta la
 * plataforma. La interpretación de negocio la aporta el traductor registrado.
 */
export interface ConnectionErrorContext {
  origin: CredentialOrigin
  code?: string
}

/**
 * Estrategia que decide cómo clasificar un error de conexión MSSQL.
 *
 * La plataforma (core) aporta el default técnico (identidad: el error crudo se
 * propaga sin clasificar). El consumidor registra su interpretación de negocio
 * (p. ej. credenciales de usuario → credenciales inválidas).
 */
export interface ConnectionErrorTranslator {
  translate(error: unknown, context: ConnectionErrorContext): unknown
}

/** Default de la plataforma: el error crudo se propaga intacto. */
const identityTranslator: ConnectionErrorTranslator = {
  translate(error) {
    return error
  },
}

let activeTranslator: ConnectionErrorTranslator = identityTranslator

/** Registra el traductor de errores de conexión. Se llama una vez en el arranque. */
export function registerConnectionErrorTranslator(translator: ConnectionErrorTranslator): void {
  activeTranslator = translator
}

/** Clasifica un error de conexión usando el traductor activo. */
export function translateConnectionError(error: unknown, context: ConnectionErrorContext): unknown {
  return activeTranslator.translate(error, context)
}
