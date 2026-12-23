import { AccessTokenDecoded } from '@auth/domain/schemas/token'

export interface ForVerifyingAccessToken {
  verifyAccessToken(token: string): Promise<AccessTokenDecoded>
}
