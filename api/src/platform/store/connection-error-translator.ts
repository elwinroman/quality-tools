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
 * Devuelve el error de negocio traducido, o `null` cuando el caso no le
 * corresponde y debe tratarse como error técnico.
 */
export interface ConnectionErrorTranslator {
  translate(error: unknown, context: ConnectionErrorContext): unknown | null
}

/** Default de la plataforma: ningún caso de negocio reconocido. */
const identityTranslator: ConnectionErrorTranslator = {
  translate() {
    return null
  },
}

let activeTranslator: ConnectionErrorTranslator = identityTranslator

/** Registra el traductor de errores de conexión. Se llama una vez en el arranque. */
export function registerConnectionErrorTranslator(translator: ConnectionErrorTranslator): void {
  activeTranslator = translator
}

/** Consulta el traductor activo; `null` significa "no es un error de negocio". */
export function translateConnectionError(error: unknown, context: ConnectionErrorContext): unknown | null {
  return activeTranslator.translate(error, context)
}
