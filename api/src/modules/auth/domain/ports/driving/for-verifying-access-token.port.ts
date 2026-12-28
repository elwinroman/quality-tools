import { AccessTokenDecoded } from '@auth/domain/schemas/token'
import type { StoreCredentials } from '@shared/domain/store'

/** Resultado de verificar un access token: identidad decodificada y credenciales del store. */
export interface VerifiedAccessToken {
  decoded: AccessTokenDecoded
  store: StoreCredentials
}

export interface ForVerifyingAccessToken {
  verifyAccessToken(token: string): Promise<VerifiedAccessToken>
}
