import { AccessTokenDecoded } from '@auth/domain/ports/driven/for-token-management.port'
import { ForVerifyingAccessToken } from '@auth/domain/ports/driving/for-verifying-access-token.port'

export class AuthenticatorProxyAdapter {
  constructor(private readonly authenticatorService: ForVerifyingAccessToken) {}

  async verifyAccessToken(token: string): Promise<AccessTokenDecoded> {
    return await this.authenticatorService.verifyAccessToken(token)
  }
}
