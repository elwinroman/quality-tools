import { Metadata } from '@grpc/grpc-js'

import { OTEL_EXPORTER_OTLP_TOKEN } from '@/config/enviroment'

/**
 * Metadata gRPC con el header Authorization cuando hay token configurado.
 * gRPC exige claves en minuscula.
 */
export function buildOtlpGrpcMetadata(): Metadata | undefined {
  if (!OTEL_EXPORTER_OTLP_TOKEN) return undefined

  const metadata = new Metadata()
  metadata.set('authorization', `Bearer ${OTEL_EXPORTER_OTLP_TOKEN}`)
  return metadata
}

/**
 * Headers HTTP con el header Authorization cuando hay token configurado.
 */
export function buildOtlpHttpHeaders(): Record<string, string> | undefined {
  if (!OTEL_EXPORTER_OTLP_TOKEN) return undefined

  return { Authorization: `Bearer ${OTEL_EXPORTER_OTLP_TOKEN}` }
}
