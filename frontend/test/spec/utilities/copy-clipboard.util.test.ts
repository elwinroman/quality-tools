import { afterEach, describe, expect, it, vi } from 'vitest'

import { copyToClipboard } from '@/utilities'

describe('copyToClipboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('debería usar la Clipboard API cuando está disponible', async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    await expect(copyToClipboard({ text: 'hola' })).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('hola')
  })

  it('debería caer al textarea cuando la Clipboard API falla', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('denied')
    })
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const execCommand = vi.fn(() => true)
    document.execCommand = execCommand

    await expect(copyToClipboard({ text: 'hola' })).resolves.toBe(true)
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(document.querySelector('textarea')).toBeNull()
  })
})
