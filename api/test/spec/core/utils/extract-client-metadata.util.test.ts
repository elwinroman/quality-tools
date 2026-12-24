import { extractClientMetadata } from '@platform/utils'
import type { Request } from 'express'
import { describe, expect, it } from 'vitest'

function requestWith(headers: Record<string, string | undefined>, ip?: string): Request {
  return { headers, ip } as unknown as Request
}

describe('extractClientMetadata', () => {
  it('returns N/A when user-agent and ip are missing', () => {
    expect(extractClientMetadata(requestWith({}))).toEqual({ userAgent: 'N/A', ip: 'N/A' })
  })

  it('clamps userAgent to 512 chars and ip to 45 chars', () => {
    const metadata = extractClientMetadata(requestWith({ 'user-agent': 'a'.repeat(600) }, '1'.repeat(60)))

    expect(metadata.userAgent).toHaveLength(512)
    expect(metadata.ip).toHaveLength(45)
  })
})
