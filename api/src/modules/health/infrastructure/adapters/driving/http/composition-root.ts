import { GetHealthStatusUseCase } from '../../../../application/get-health-status.use-case'
import { CacheHealthCheckAdapter } from '../../driven/cache-health-check.adapter'
import { OtlpHealthCheckAdapter } from '../../driven/otlp-health-check.adapter'
import { SentryHealthCheckAdapter } from '../../driven/sentry-health-check.adapter'
import { HealthController } from './health.controller'

const compositionRoot = () => {
  const checks = [new CacheHealthCheckAdapter(), new OtlpHealthCheckAdapter(), new SentryHealthCheckAdapter()]
  const getHealthStatusUseCase = new GetHealthStatusUseCase(checks)
  const healthController = new HealthController(getHealthStatusUseCase)

  return { healthController }
}

export const { healthController } = compositionRoot()
