import { ExpressLayerType } from '@opentelemetry/instrumentation-express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  AggregationType,
  BatchSpanProcessor,
  NodeSDK,
  OTLPMetricExporter,
  OTLPTraceExporter,
  PeriodicExportingMetricReader,
  getNodeAutoInstrumentations,
  sdkShutdown,
  sdkStart,
} = vi.hoisted(() => ({
  AggregationType: { EXPLICIT_BUCKET_HISTOGRAM: 4 },
  BatchSpanProcessor: vi.fn(),
  NodeSDK: vi.fn(),
  OTLPMetricExporter: vi.fn(),
  OTLPTraceExporter: vi.fn(),
  PeriodicExportingMetricReader: vi.fn(),
  getNodeAutoInstrumentations: vi.fn(() => []),
  sdkShutdown: vi.fn(async () => undefined),
  sdkStart: vi.fn(),
}))

vi.mock('@opentelemetry/auto-instrumentations-node', () => ({ getNodeAutoInstrumentations }))
vi.mock('@opentelemetry/exporter-metrics-otlp-grpc', () => ({ OTLPMetricExporter }))
vi.mock('@opentelemetry/exporter-trace-otlp-grpc', () => ({ OTLPTraceExporter }))
vi.mock('@opentelemetry/sdk-metrics', () => ({ AggregationType, PeriodicExportingMetricReader }))
vi.mock('@opentelemetry/sdk-node', () => ({ NodeSDK }))
vi.mock('@opentelemetry/sdk-trace', () => ({ BatchSpanProcessor }))

interface TelemetryConfig {
  OTEL_EXPORTER_OTLP_ENDPOINT: string
  OTEL_EXPORTER_OTLP_METRICS_ENDPOINT?: string
  OTEL_EXPORTER_OTLP_TRACES_ENDPOINT?: string
  OTEL_EXPORTER_OTLP_TOKEN?: string
  OTEL_METRICS_ENABLED: boolean
  OTEL_TRACES_ENABLED: boolean
}

const defaultConfig: TelemetryConfig = {
  OTEL_EXPORTER_OTLP_ENDPOINT: 'http://otel-collector:4317',
  OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: undefined,
  OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: undefined,
  OTEL_EXPORTER_OTLP_TOKEN: undefined,
  OTEL_METRICS_ENABLED: false,
  OTEL_TRACES_ENABLED: false,
}

async function loadTelemetry(overrides: Partial<TelemetryConfig> = {}) {
  vi.doMock('@/config/enviroment', () => ({
    OTEL_DEPLOYMENT_ENV: 'test',
    OTEL_METRIC_EXPORT_INTERVAL: 15000,
    OTEL_METRIC_EXPORT_TIMEOUT: 5000,
    OTEL_RESOURCE_ATTRIBUTES: 'project=quality-tools',
    OTEL_SERVICE_NAME: 'quality-tools-api',
    ...defaultConfig,
    ...overrides,
  }))

  return await import('@platform/observability/opentelemetry/telemetry')
}

describe('opentelemetry-telemetry', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.resetModules()
    NodeSDK.mockImplementation(function () {
      return { start: sdkStart, shutdown: sdkShutdown }
    })
  })

  describe('buildTracesEndpointUrl', () => {
    it('debería preferir OTEL_EXPORTER_OTLP_TRACES_ENDPOINT cuando está configurado', async () => {
      const { buildTracesEndpointUrl } = await loadTelemetry({
        OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: 'http://tempo:4317/custom',
      })

      expect(buildTracesEndpointUrl()).toBe('http://tempo:4317/custom')
    })

    it('debería devolver el endpoint base gRPC sin agregar path y recortando la barra final', async () => {
      const { buildTracesEndpointUrl } = await loadTelemetry({
        OTEL_EXPORTER_OTLP_ENDPOINT: 'http://otel-collector:4317/',
      })

      expect(buildTracesEndpointUrl()).toBe('http://otel-collector:4317')
    })
  })

  describe('startTelemetry', () => {
    it('no debería construir el SDK cuando métricas y traces están desactivados', async () => {
      const { startTelemetry, shutdownTelemetry } = await loadTelemetry()

      startTelemetry()

      expect(NodeSDK).not.toHaveBeenCalled()
      await expect(shutdownTelemetry()).resolves.toBeUndefined()
    })

    it('debería arrancar sólo traces cuando OTEL_TRACES_ENABLED=true', async () => {
      const { startTelemetry } = await loadTelemetry({ OTEL_TRACES_ENABLED: true })

      startTelemetry()

      expect(NodeSDK).toHaveBeenCalledOnce()
      const configuration = NodeSDK.mock.calls[0][0]
      expect(configuration.spanProcessors).toHaveLength(1)
      expect(BatchSpanProcessor).toHaveBeenCalledOnce()
      expect(OTLPTraceExporter).toHaveBeenCalledWith({
        url: 'http://otel-collector:4317',
        metadata: undefined,
      })
      expect(configuration.metricReaders).toEqual([])
      expect(sdkStart).toHaveBeenCalledOnce()
    })

    it('debería mantener métricas y apagar traces cuando sólo métricas está activo', async () => {
      const { startTelemetry } = await loadTelemetry({ OTEL_METRICS_ENABLED: true })

      startTelemetry()

      expect(NodeSDK).toHaveBeenCalledOnce()
      const configuration = NodeSDK.mock.calls[0][0]
      expect(configuration.spanProcessors).toEqual([])
      expect(PeriodicExportingMetricReader).toHaveBeenCalledOnce()
      expect(OTLPMetricExporter).toHaveBeenCalledWith({
        url: 'http://otel-collector:4317',
        timeoutMillis: 5000,
        metadata: undefined,
      })
      expect(sdkStart).toHaveBeenCalledOnce()
    })

    it('debería fijar los cortes del SDK de C# en http.server.request.duration y core.operation.duration', async () => {
      const { startTelemetry } = await loadTelemetry({ OTEL_METRICS_ENABLED: true })

      startTelemetry()

      expect(NodeSDK.mock.calls[0][0].views).toEqual([
        {
          instrumentName: 'http.server.request.duration',
          aggregation: {
            type: AggregationType.EXPLICIT_BUCKET_HISTOGRAM,
            options: {
              boundaries: [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10],
            },
          },
        },
        {
          instrumentName: 'core.operation.duration',
          aggregation: {
            type: AggregationType.EXPLICIT_BUCKET_HISTOGRAM,
            options: {
              boundaries: [0.005, 0.01, 0.025, 0.05, 0.1, 0.2, 0.25, 0.4, 0.5, 0.75, 1, 2, 2.5, 4, 5, 7.5, 10, 30],
            },
          },
        },
      ])
    })

    it('no debería registrar vistas de métricas cuando métricas está desactivado', async () => {
      const { startTelemetry } = await loadTelemetry({ OTEL_TRACES_ENABLED: true })

      startTelemetry()

      expect(NodeSDK.mock.calls[0][0].views).toEqual([])
    })

    it('debería enviar el token como metadata authorization en gRPC', async () => {
      const { startTelemetry } = await loadTelemetry({
        OTEL_TRACES_ENABLED: true,
        OTEL_METRICS_ENABLED: true,
        OTEL_EXPORTER_OTLP_TOKEN: 'secret-token',
      })

      startTelemetry()

      const traceConfig = OTLPTraceExporter.mock.calls[0][0]
      const metricConfig = OTLPMetricExporter.mock.calls[0][0]
      expect(traceConfig.metadata.get('authorization')).toEqual(['Bearer secret-token'])
      expect(metricConfig.metadata.get('authorization')).toEqual(['Bearer secret-token'])
    })

    it('no debería autodetectar recursos del proceso ni del host', async () => {
      const { startTelemetry } = await loadTelemetry({ OTEL_TRACES_ENABLED: true })

      startTelemetry()

      expect(NodeSDK.mock.calls[0][0].autoDetectResources).toBe(false)
    })

    it('debería apagar dns, net y el preflight CORS, e ignorar los layers de Express', async () => {
      const { startTelemetry } = await loadTelemetry({ OTEL_TRACES_ENABLED: true })

      startTelemetry()

      expect(getNodeAutoInstrumentations).toHaveBeenCalledWith(
        expect.objectContaining({
          '@opentelemetry/instrumentation-dns': { enabled: false },
          '@opentelemetry/instrumentation-net': { enabled: false },
          '@opentelemetry/instrumentation-express': {
            ignoreLayersType: [ExpressLayerType.MIDDLEWARE, ExpressLayerType.ROUTER, ExpressLayerType.REQUEST_HANDLER],
          },
          '@opentelemetry/instrumentation-router': { enabled: false },
          '@opentelemetry/instrumentation-http': { ignoreIncomingRequestHook: expect.any(Function) },
        }),
      )
    })

    it('debería ignorar solo los requests OPTIONS como preflight', async () => {
      const { shouldIgnoreIncomingRequest } = await loadTelemetry()

      expect(shouldIgnoreIncomingRequest({ method: 'OPTIONS' })).toBe(true)
      expect(shouldIgnoreIncomingRequest({ method: 'GET' })).toBe(false)
      expect(shouldIgnoreIncomingRequest({ method: 'POST' })).toBe(false)
      expect(shouldIgnoreIncomingRequest({})).toBe(false)
    })

    it('debería iniciar el SDK una sola vez aunque se invoque repetido', async () => {
      const { startTelemetry } = await loadTelemetry({ OTEL_TRACES_ENABLED: true })

      startTelemetry()
      startTelemetry()

      expect(NodeSDK).toHaveBeenCalledOnce()
    })

    it('debería reiniciar el estado si el SDK falla al arrancar', async () => {
      const { startTelemetry } = await loadTelemetry({ OTEL_TRACES_ENABLED: true })
      sdkStart.mockImplementationOnce(() => {
        throw new Error('boom')
      })
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

      startTelemetry()
      startTelemetry()

      expect(NodeSDK).toHaveBeenCalledTimes(2)
      warn.mockRestore()
    })
  })
})
