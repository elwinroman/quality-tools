import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-grpc'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-grpc'
import { ExpressLayerType } from '@opentelemetry/instrumentation-express'
import { AggregationType, PeriodicExportingMetricReader, type ViewOptions } from '@opentelemetry/sdk-metrics'
import { NodeSDK } from '@opentelemetry/sdk-node'
import { BatchSpanProcessor, type SpanExporter, type SpanProcessor } from '@opentelemetry/sdk-trace'

import {
  OTEL_DEPLOYMENT_ENV,
  OTEL_EXPORTER_OTLP_ENDPOINT,
  OTEL_EXPORTER_OTLP_METRICS_ENDPOINT,
  OTEL_EXPORTER_OTLP_TRACES_ENDPOINT,
  OTEL_METRIC_EXPORT_INTERVAL,
  OTEL_METRIC_EXPORT_TIMEOUT,
  OTEL_METRICS_ENABLED,
  OTEL_RESOURCE_ATTRIBUTES,
  OTEL_SERVICE_NAME,
  OTEL_TRACES_ENABLED,
} from '@/config/enviroment'

import { buildOtlpGrpcMetadata } from './auth'
import { OPERATION_DURATION_BOUNDARIES_SECONDS, OPERATION_DURATION_INSTRUMENT } from './operation-metrics'
import { RedactingSpanExporter } from './redacting-span-exporter'
import { buildOtelResource } from './resource'

let telemetrySdk: NodeSDK | null = null

export function startTelemetry(): void {
  if ((!OTEL_METRICS_ENABLED && !OTEL_TRACES_ENABLED) || telemetrySdk) return

  try {
    telemetrySdk = new NodeSDK({
      resource: buildOtelResource(OTEL_SERVICE_NAME, OTEL_DEPLOYMENT_ENV, OTEL_RESOURCE_ATTRIBUTES),
      // Sin esto NodeSDK activa [envDetector, processDetector, hostDetector], que agregan
      // process.command_args (la linea de comandos completa), process.executable.*, process.pid
      // y host.* a cada senal. Es ruido de alta cardinalidad y no lo consume ningun tablero.
      // OTEL_RESOURCE_ATTRIBUTES ya se parsea en buildOtelResource, asi que envDetector es redundante.
      autoDetectResources: false,
      // Un array vacío desactiva la señal sin consultar OTEL_*_EXPORTER del entorno.
      metricReaders: buildMetricReaders(),
      views: buildMetricViews(),
      spanProcessors: buildSpanProcessors(),
      instrumentations: [
        getNodeAutoInstrumentations({
          '@opentelemetry/instrumentation-fs': { enabled: false },
          // dns y net generan un span por cada resolucion DNS y por cada conexion TCP: alto
          // volumen y ningun valor para diagnosticar la aplicacion. El span de la query ya lo
          // aporta la instrumentacion de tedious.
          '@opentelemetry/instrumentation-dns': { enabled: false },
          '@opentelemetry/instrumentation-net': { enabled: false },
          // Los preflight CORS (OPTIONS) no son trafico de negocio y ensucian la lista de traces.
          '@opentelemetry/instrumentation-http': { ignoreIncomingRequestHook: shouldIgnoreIncomingRequest },
          // Los layers de Express duplican spans sin metodo HTTP; el flujo ya lo describen
          // el span HTTP y los spans de casos de uso/adapters.
          '@opentelemetry/instrumentation-express': {
            ignoreLayersType: [ExpressLayerType.MIDDLEWARE, ExpressLayerType.ROUTER, ExpressLayerType.REQUEST_HANDLER],
          },
          // instrumentation-router duplica spans de las capas de Express
          '@opentelemetry/instrumentation-router': { enabled: false },
        }),
      ],
    })

    telemetrySdk.start()
  } catch (err) {
    telemetrySdk = null
    console.warn('[observability] No se pudo iniciar OpenTelemetry.', {
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

export async function shutdownTelemetry(): Promise<void> {
  await telemetrySdk?.shutdown()
}

function buildMetricReaders(): PeriodicExportingMetricReader[] {
  if (!OTEL_METRICS_ENABLED) return []

  const url = buildMetricsEndpointUrl()
  const exporter = new OTLPMetricExporter({
    url,
    timeoutMillis: OTEL_METRIC_EXPORT_TIMEOUT,
    metadata: buildOtlpGrpcMetadata(),
  })

  return [
    new PeriodicExportingMetricReader({
      exporter,
      exportIntervalMillis: OTEL_METRIC_EXPORT_INTERVAL,
      exportTimeoutMillis: OTEL_METRIC_EXPORT_TIMEOUT,
    }),
  ]
}

/**
 * Cortes del histograma `http.server.request.duration` en segundos. Replica los
 * `HttpServerDurationBoundaries` del SDK de observabilidad en C#: sin vista propia el
 * instrumento hereda los cortes por defecto del SDK, pensados en milisegundos, que
 * colapsan casi todo el tráfico en un único bucket. El instrumento cliente ya trae
 * sus propios cortes desde la instrumentación.
 */
export const HTTP_SERVER_DURATION_BOUNDARIES_SECONDS = [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10] as const

function buildMetricViews(): ViewOptions[] {
  if (!OTEL_METRICS_ENABLED) return []

  return [
    {
      instrumentName: 'http.server.request.duration',
      aggregation: {
        type: AggregationType.EXPLICIT_BUCKET_HISTOGRAM,
        options: { boundaries: [...HTTP_SERVER_DURATION_BOUNDARIES_SECONDS] },
      },
    },
    {
      instrumentName: OPERATION_DURATION_INSTRUMENT,
      aggregation: {
        type: AggregationType.EXPLICIT_BUCKET_HISTOGRAM,
        options: { boundaries: [...OPERATION_DURATION_BOUNDARIES_SECONDS] },
      },
    },
  ]
}

function buildSpanProcessors(): SpanProcessor[] {
  if (!OTEL_TRACES_ENABLED) return []

  const url = buildTracesEndpointUrl()
  const exporter: SpanExporter = new OTLPTraceExporter({ url, metadata: buildOtlpGrpcMetadata() })

  return [new BatchSpanProcessor({ exporter: new RedactingSpanExporter(exporter) })]
}

function buildMetricsEndpointUrl(): string {
  if (OTEL_EXPORTER_OTLP_METRICS_ENDPOINT) return OTEL_EXPORTER_OTLP_METRICS_ENDPOINT

  return OTEL_EXPORTER_OTLP_ENDPOINT.replace(/\/$/, '')
}

export function buildTracesEndpointUrl(): string {
  if (OTEL_EXPORTER_OTLP_TRACES_ENDPOINT) return OTEL_EXPORTER_OTLP_TRACES_ENDPOINT

  return OTEL_EXPORTER_OTLP_ENDPOINT.replace(/\/$/, '')
}

/**
 * Descarta el preflight CORS (OPTIONS) de traces: no es trafico de negocio y duplica
 * cada request del frontend en la lista de traces.
 */
export function shouldIgnoreIncomingRequest(request: { method?: string }): boolean {
  return request.method === 'OPTIONS'
}
