import { AccessTokenDecoded } from '@auth/domain/ports/driven/for-token-management.port'
import { ForVerifyingAccessToken } from '@auth/domain/ports/driving/for-verifying-access-token.port'

import { VerifyAccessTokenUseCase } from './use-cases'

export class AccessTokenVerificationService implements ForVerifyingAccessToken {
  constructor(private readonly verifyAccessTokenUC: VerifyAccessTokenUseCase) {}

  async verifyAccessToken(token: string): Promise<AccessTokenDecoded> {
    return this.verifyAccessTokenUC.execute(token)
  }
}
