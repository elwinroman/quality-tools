import { AccessTokenDecoded } from '../drivens/for-token-management.port'

export interface ForProxyAuthenticating {
  verifyAccessToken(token: string): Promise<AccessTokenDecoded>
}
