/**
 * Puerto driving que publica la resolución del servidor de instancia (cServer)
 * de un usuario, para que otros módulos lo consuman sin acoplarse al almacén de
 * usuarios de auth. Devuelve `null` cuando el usuario no existe.
 */
export interface ForResolvingUserServer {
  resolve(userId: number): Promise<string | null>
}
