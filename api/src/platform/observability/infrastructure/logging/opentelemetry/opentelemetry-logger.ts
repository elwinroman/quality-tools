import { SeverityNumber } from '@opentelemetry/api-logs'
import { OTLPLogExporter as OTLPLogExporterGrpc } from '@opentelemetry/exporter-logs-otlp-grpc'
import { OTLPLogExporter as OTLPLogExporterHttp } from '@opentelemetry/exporter-logs-otlp-http'
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs'
import { Context, Logger, LoggerLevel, Message } from '@platform/observability/domain/logger'
import { buildOtlpGrpcMetadata, buildOtlpHttpHeaders } from '@platform/observability/infrastructure/telemetry/otlp-auth'

import {
  LOG_EXPORT_LEVEL,
  OTEL_DEPLOYMENT_ENV,
  OTEL_EXPORTER_OTLP_ENDPOINT,
  OTEL_EXPORTER_OTLP_LOGS_ENDPOINT,
  OTEL_EXPORTER_OTLP_PROTOCOL,
  OTEL_LOG_EXPORT_INTERVAL,
  OTEL_LOG_EXPORT_TIMEOUT,
  OTEL_RESOURCE_ATTRIBUTES,
  OTEL_SERVICE_NAME,
} from '@/config/enviroment'

import { buildLogContext, flattenLogAttributes } from '../log-attributes.mapper'
import { buildOtelResource } from './otel-resource'
import { WarningLogRecordExporter } from './warning-log-record-exporter'

export class OpenTelemetryLogger implements Logger {
  private readonly provider: LoggerProvider
  private readonly logger

  constructor() {
    const logsEndpointUrl = buildLogsEndpointUrl()
    const exporter =
      OTEL_EXPORTER_OTLP_PROTOCOL === 'grpc'
        ? new OTLPLogExporterGrpc({ url: logsEndpointUrl, metadata: buildOtlpGrpcMetadata() })
        : new OTLPLogExporterHttp({ url: logsEndpointUrl, headers: buildOtlpHttpHeaders() })

    this.provider = new LoggerProvider({
      resource: buildOtelResource(OTEL_SERVICE_NAME, OTEL_DEPLOYMENT_ENV, OTEL_RESOURCE_ATTRIBUTES),
      processors: [
        new BatchLogRecordProcessor({
          exporter: new WarningLogRecordExporter(exporter),
          scheduledDelayMillis: OTEL_LOG_EXPORT_INTERVAL,
          exportTimeoutMillis: OTEL_LOG_EXPORT_TIMEOUT,
        }),
      ],
    })

    this.logger = this.provider.getLogger(OTEL_SERVICE_NAME)
  }

  debug(message: Message, context?: Context): void {
    this.emit('debug', message, context)
  }

  info(message: Message, context?: Context): void {
    this.emit('info', message, context)
  }

  warn(message: Message, context?: Context): void {
    this.emit('warn', message, context)
  }

  error(message: Message, context?: Context): void {
    this.emit('error', message, context)
  }

  fatal(message: Message, context?: Context): void {
    this.emit('fatal', message, context)
  }

  async shutdown(): Promise<void> {
    await this.provider.shutdown()
  }

  private emit(level: LoggerLevel, message: Message, context?: Context): void {
    if (severityNumberByLevel[level] < severityNumberByLevel[LOG_EXPORT_LEVEL]) return

    const logContext = buildLogContext(context)

    this.logger.emit({
      timestamp: Date.now(),
      severityNumber: severityNumberByLevel[level],
      severityText: level.toUpperCase(),
      body: message,
      attributes: flattenLogAttributes(logContext),
    })
  }
}

const severityNumberByLevel: Record<LoggerLevel, SeverityNumber> = {
  debug: SeverityNumber.DEBUG,
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
  fatal: SeverityNumber.FATAL,
}

function buildLogsEndpointUrl(): string {
  if (OTEL_EXPORTER_OTLP_LOGS_ENDPOINT) return OTEL_EXPORTER_OTLP_LOGS_ENDPOINT

  const baseEndpoint = OTEL_EXPORTER_OTLP_ENDPOINT.replace(/\/$/, '')
  return OTEL_EXPORTER_OTLP_PROTOCOL === 'grpc' ? baseEndpoint : `${baseEndpoint}/v1/logs`
}
