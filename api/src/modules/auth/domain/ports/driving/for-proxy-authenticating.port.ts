import { AccessTokenDecoded } from '../driven/for-token-management.port'

export interface ForProxyAuthenticating {
  verifyAccessToken(token: string): Promise<AccessTokenDecoded>
}
