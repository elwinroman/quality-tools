import { z } from 'zod'

/**
 * Schema Zod de la conexión a un store (host, database, user, password).
 *
 * Vive en el adaptador driving (HTTP) porque valida input no confiable en el
 * borde. NO vive en el dominio: `StoreUserSchema` (@shared/domain/store) sigue
 * siendo la interfaz pura del modelo; este schema es solo la validación de los
 * campos de conexión para los requests HTTP.
 */
export const StoreConnectionSchema = z.object({
  host: z.string().min(1).max(64).describe('Servidor SQL Server'),
  database: z.string().min(1).max(128).describe('Base de datos de conexión'),
  user: z.string().min(1).max(64).describe('Usuario SQL (login)'),
  password: z.string().max(64).describe('Contraseña (puede ser vacía)'),
})
