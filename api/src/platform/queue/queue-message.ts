import { randomUUID } from 'node:crypto'

/** Mensaje serializable de cola, independiente del transporte. */
export interface QueueMessage<T = unknown> {
  id: string
  kind: string
  payload: T
  createdAt: string
}

export function createQueueMessage<T>(kind: string, payload: T): QueueMessage<T> {
  return {
    id: randomUUID(),
    kind,
    payload,
    createdAt: new Date().toISOString(),
  }
}

/** Parsea y valida un mensaje de cola; devuelve `null` si no es válido. */
export function parseQueueMessage(raw: string): QueueMessage | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }

  if (!parsed || typeof parsed !== 'object') return null

  const candidate = parsed as Partial<QueueMessage>
  if (typeof candidate.id !== 'string' || typeof candidate.kind !== 'string' || typeof candidate.createdAt !== 'string') {
    return null
  }
  if (!('payload' in candidate)) return null

  return candidate as QueueMessage
}
