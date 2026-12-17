import { AccessTokenDecoded } from '../driven/for-token-management.port'

export interface ForVerifyingAccessToken {
  verifyAccessToken(token: string): Promise<AccessTokenDecoded>
}
