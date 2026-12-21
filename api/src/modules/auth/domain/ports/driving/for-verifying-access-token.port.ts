import { AccessTokenDecoded } from '../driven/for-verifying-tokens.port'

export interface ForVerifyingAccessToken {
  verifyAccessToken(token: string): Promise<AccessTokenDecoded>
}
