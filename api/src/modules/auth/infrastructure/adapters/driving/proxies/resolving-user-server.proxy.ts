import { ForManagingUsers } from '@auth/domain/ports/driven/for-managing-users.port'
import { ForResolvingUserServer } from '@auth/domain/ports/driving/for-resolving-user-server.port'

/**
 * Proxy driving hacia la resolución del servidor de instancia de un usuario:
 * consume el almacén de usuarios de auth y expone solo el `cServer`, sin filtrar
 * el resto de la entidad de usuario.
 */
export class ResolvingUserServerProxy implements ForResolvingUserServer {
  constructor(private readonly managingUsers: ForManagingUsers) {}

  async resolve(userId: number): Promise<string | null> {
    const user = await this.managingUsers.getById(userId)
    return user?.host ?? null
  }
}
