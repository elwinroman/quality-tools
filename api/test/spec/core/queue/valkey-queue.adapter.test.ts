import type { Logger } from '@platform/logging/logger.port'
import { createQueueMessage, type QueueMessage } from '@platform/queue/queue-message'
import { ValkeyQueueConsumerAdapter, ValkeyQueuePublisherAdapter } from '@platform/queue/valkey-queue.adapter'
import type { Redis } from 'ioredis'
import { describe, expect, it, vi } from 'vitest'

function createLogger(): Logger {
  return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), fatal: vi.fn() }
}

describe('ValkeyQueuePublisherAdapter', () => {
  it('debería publicar el mensaje serializado con LPUSH en la clave configurada', async () => {
    const lpush = vi.fn(async () => 1)
    const adapter = new ValkeyQueuePublisherAdapter({ lpush } as unknown as Redis, 'audit:queue')
    const message = createQueueMessage('login-audit', { idUser: 42 })

    await adapter.publish(message)

    expect(lpush).toHaveBeenCalledWith('audit:queue', JSON.stringify(message))
  })

  it('debería propagar el error de publicación para permitir el fallback', async () => {
    const lpush = vi.fn(async () => {
      throw new Error('valkey down')
    })
    const adapter = new ValkeyQueuePublisherAdapter({ lpush } as unknown as Redis, 'audit:queue')

    await expect(adapter.publish(createQueueMessage('login-audit', { idUser: 42 }))).rejects.toThrow('valkey down')
  })
})

describe('ValkeyQueueConsumerAdapter', () => {
  it('debería consumir, parsear y entregar el mensaje al handler, y detenerse al pedirlo', async () => {
    const message = createQueueMessage('search-audit', { search: 'vw_orders' })
    const handler = vi.fn(async () => undefined)
    let rejectBrpop: ((error: Error) => void) | null = null
    let calls = 0

    const brpop = vi.fn(() => {
      calls += 1
      if (calls === 1) return Promise.resolve(['audit:queue', JSON.stringify(message)])
      return new Promise<never>((_, reject) => {
        rejectBrpop = reject
      })
    })

    const client = {
      brpop,
      disconnect: vi.fn(() => rejectBrpop?.(new Error('closed'))),
    }
    const logger = createLogger()
    const adapter = new ValkeyQueueConsumerAdapter(client as unknown as Redis, 'audit:queue', logger)

    adapter.start(handler)
    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(1))
    expect(handler).toHaveBeenCalledWith(message as QueueMessage)

    await expect(adapter.stop()).resolves.toBeUndefined()
    expect(client.disconnect).toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })
})
