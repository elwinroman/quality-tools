import { AccessTokenDecoded } from '@auth/domain/ports/driven/for-token-management.port'
import { ForProxyAuthenticating } from '@auth/domain/ports/driving/for-proxy-authenticating.port'

export class AuthenticatorProxyAdapter {
  constructor(private readonly authenticatorService: ForProxyAuthenticating) {}

  async verifyAccessToken(token: string): Promise<AccessTokenDecoded> {
    return await this.authenticatorService.verifyAccessToken(token)
  }
}
