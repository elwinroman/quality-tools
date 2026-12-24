import { Tracer } from '@platform/observability/tracer.port'

import { OpenTelemetryTracer } from './opentelemetry/opentelemetry-tracer'

/** Singleton de infraestructura para no crear un tracer por dependencia. */
export const tracer: Tracer = new OpenTelemetryTracer()
