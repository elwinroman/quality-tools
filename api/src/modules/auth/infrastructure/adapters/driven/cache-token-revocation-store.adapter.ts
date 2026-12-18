import { ForTokenRevocation, RevocableToken } from '@auth/domain/ports/driven/for-token-revocation.port'
import { KeyValueStore } from '@core/cache/key-value-store.port'

export class CacheTokenRevocationStoreAdapter implements ForTokenRevocation {
  constructor(private readonly cacheRepository: KeyValueStore) {}

  async isRevoked(jti: string): Promise<boolean> {
    const value = await this.cacheRepository.get(this.buildKey(jti))
    return value !== null
  }

  async revoke(token: RevocableToken, expiresInSeconds: number): Promise<void> {
    await this.cacheRepository.set(
      this.buildKey(token.jti),
      JSON.stringify({ type: token.type, jti: token.jti, user_id: token.userId }),
      expiresInSeconds,
    )
  }

  private buildKey(jti: string): string {
    return `blacklist:${jti}`
  }
}
