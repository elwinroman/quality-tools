import { createQueueMessage, parseQueueMessage } from '@platform/queue/queue-message'
import { describe, expect, it } from 'vitest'

describe('queue-message', () => {
  it('debería crear un mensaje con id, kind, payload y createdAt', () => {
    const message = createQueueMessage('login-audit', { idUser: 42 })

    expect(message.id).toEqual(expect.any(String))
    expect(message.kind).toBe('login-audit')
    expect(message.payload).toEqual({ idUser: 42 })
    expect(Number.isNaN(Date.parse(message.createdAt))).toBe(false)
  })

  it('debería parsear un mensaje válido', () => {
    const message = createQueueMessage('login-audit', { idUser: 42 })

    expect(parseQueueMessage(JSON.stringify(message))).toEqual(message)
  })

  it('debería devolver null para JSON inválido o mensajes incompletos', () => {
    expect(parseQueueMessage('no-es-json')).toBeNull()
    expect(parseQueueMessage('null')).toBeNull()
    expect(parseQueueMessage(JSON.stringify({ id: '1', kind: 'x', createdAt: 'now' }))).toBeNull()
    expect(parseQueueMessage(JSON.stringify({ id: '1', kind: 'x', payload: {} }))).toBeNull()
  })
})
