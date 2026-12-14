import { describe, expect, test } from 'bun:test'
import { ANALYTICS_CONSENT_COOKIE } from '@/lib/analytics-consent'
import { gaSessionFromCookies } from './analytics-server'

describe('GA4 attribution consent', () => {
  test('reads the client ID with explicit analytics consent', () => {
    const cookies = new Map([
      [ANALYTICS_CONSENT_COOKIE, 'granted'],
      ['_ga', 'GA1.1.123.456'],
    ])

    expect(gaSessionFromCookies((name) => cookies.get(name))).toEqual({
      clientId: '123.456',
      sessionId: null,
    })
  })

  test('reads a GA client id for an allowed visitor who has not stored a grant', () => {
    const cookies = new Map([['_ga', 'GA1.1.123.456']])
    expect(gaSessionFromCookies((name) => cookies.get(name), true)).toEqual({
      clientId: '123.456',
      sessionId: null,
    })
  })

  test('a stored rejection wins even when the caller marks analytics allowed', () => {
    const cookies = new Map([
      [ANALYTICS_CONSENT_COOKIE, 'denied'],
      ['_ga', 'GA1.1.123.456'],
    ])
    expect(gaSessionFromCookies((name) => cookies.get(name), true)).toBeNull()
  })

  test.each([undefined, 'denied'])('ignores retained GA cookies with consent %s', (choice) => {
    const cookies = new Map<string, string | undefined>([
      [ANALYTICS_CONSENT_COOKIE, choice],
      ['_ga', 'GA1.1.123.456'],
    ])

    expect(gaSessionFromCookies((name) => cookies.get(name))).toBeNull()
  })
})
