/**
 * Origen de las credenciales de conexión al store: de la propia aplicación
 * (cuenta de servicio) o del usuario final (cuenta SQL del usuario logueado).
 *
 * Determina cómo se clasifica un fallo de conexión: credenciales de la app →
 * error técnico; credenciales del usuario → credenciales inválidas (negocio)
 * o base de datos no disponible (técnico).
 */
export enum CredentialOrigin {
  Application = 'application',
  User = 'user',
}
