import type { CredentialOrigin } from './credential-origin'

/**
 * Representa la información de conexión a un store (base de datos).
 */
export interface StoreUserSchema {
  /** El host o dirección del servidor donde se encuentra la base de datos. */
  host: string

  /** El nombre de la base de datos a la que se desea conectar. */
  database: string

  /** El nombre de usuario utilizado para autenticar la conexión a la base de datos. */
  user: string

  /** La contraseña del usuario para la autenticación en la base de datos. */
  password: string
}

/**
 * Credenciales de conexión con su origen: quién es dueño de las credenciales.
 *
 * El origen no es una decisión de negocio por operación, sino una etiqueta que
 * viaja con las credenciales desde su fuente (estáticas de la app o de la sesión
 * del usuario). El traductor de errores de conexión lo usa para clasificar un
 * fallo de login como técnico (app) o de negocio (usuario).
 */
export interface StoreCredentials {
  /** Credenciales en texto plano, acotadas al llamador. */
  credentials: StoreUserSchema

  /** Origen de las credenciales: aplicación o usuario final. */
  origin: CredentialOrigin
}
