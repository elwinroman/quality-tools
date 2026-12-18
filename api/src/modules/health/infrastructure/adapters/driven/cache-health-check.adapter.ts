import { cacheRepository } from '@core/cache'

import { CACHE_PROVIDER } from '@/config/enviroment'

import { HealthCheck, HealthCheckResult } from '../../../domain/health-check'

export class CacheHealthCheckAdapter implements HealthCheck {
  readonly name = 'cache'

  async check(): Promise<HealthCheckResult> {
    const start = Date.now()

    try {
      const response = await cacheRepository.ping()

      return {
        name: this.name,
        status: response === 'PONG' ? 'up' : 'down',
        latencyMs: Date.now() - start,
        details: { provider: CACHE_PROVIDER, response },
      }
    } catch (err) {
      return {
        name: this.name,
        status: 'down',
        latencyMs: Date.now() - start,
        details: { provider: CACHE_PROVIDER },
        error: err instanceof Error ? err.message : String(err),
      }
    }
  }
}
