import { GetHealthStatusUseCase } from '../../../../application/get-health-status.use-case'
import { OtlpHealthCheckAdapter } from '../../driven/otlp-health-check.adapter'
import { SentryHealthCheckAdapter } from '../../driven/sentry-health-check.adapter'
import { ValkeyHealthCheckAdapter } from '../../driven/valkey-health-check.adapter'
import { HealthController } from './health.controller'

const compositionRoot = () => {
  const checks = [new ValkeyHealthCheckAdapter(), new OtlpHealthCheckAdapter(), new SentryHealthCheckAdapter()]
  const getHealthStatusUseCase = new GetHealthStatusUseCase(checks)
  const healthController = new HealthController(getHealthStatusUseCase)

  return { healthController }
}

export const { healthController } = compositionRoot()
