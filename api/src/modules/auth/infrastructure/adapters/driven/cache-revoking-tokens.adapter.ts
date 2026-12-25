import { ForRevokingTokens, RevocableToken } from '@auth/domain/ports/driven/for-revoking-tokens.port'
import { KeyValueStore } from '@platform/cache/key-value-store.port'
import { traceOperation } from '@platform/observability/trace-operation'

@traceOperation({ exclude: ['buildKey'] })
export class CacheRevokingTokensAdapter implements ForRevokingTokens {
  constructor(private readonly keyValueStore: KeyValueStore) {}

  async isRevoked(jti: string): Promise<boolean> {
    const value = await this.keyValueStore.get(this.buildKey(jti))
    return value !== null
  }

  async revoke(token: RevocableToken, expiresInSeconds: number): Promise<void> {
    await this.keyValueStore.set(
      this.buildKey(token.jti),
      JSON.stringify({ type: token.type, jti: token.jti, user_id: token.userId, createdAt: new Date().toISOString() }),
      expiresInSeconds,
    )
  }

  private buildKey(jti: string): string {
    return `blacklist:${jti}`
  }
}
