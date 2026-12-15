import { describe, expect, test } from 'bun:test'
import { ANALYTICS_CONSENT_COOKIE } from '@/lib/analytics-consent'
import { dataFastSessionFromCookies } from '@/lib/datafast-server'

// MARK: - DataFast server-side attribution cookies

describe('dataFastSessionFromCookies', () => {
  test('returns the visitor and session ids when both cookies exist', () => {
    const cookies = new Map([
      [ANALYTICS_CONSENT_COOKIE, 'granted'],
      ['datafast_visitor_id', ' visitor-123 '],
      ['datafast_session_id', ' session-456 '],
    ])

    expect(dataFastSessionFromCookies((name) => cookies.get(name))).toEqual({
      visitorId: 'visitor-123',
      sessionId: 'session-456',
    })
  })

  test('returns null when either cookie is missing', () => {
    expect(dataFastSessionFromCookies(() => undefined)).toBeNull()
    expect(
      dataFastSessionFromCookies((name) =>
        new Map([
          [ANALYTICS_CONSENT_COOKIE, 'granted'],
          ['datafast_visitor_id', 'visitor-123'],
        ]).get(name),
      ),
    ).toBeNull()
  })

  test('reads attribution cookies when analytics is allowed without a grant cookie', () => {
    const cookies = new Map([
      ['datafast_visitor_id', 'visitor-123'],
      ['datafast_session_id', 'session-456'],
    ])
    expect(dataFastSessionFromCookies((name) => cookies.get(name), true)).toEqual({
      visitorId: 'visitor-123',
      sessionId: 'session-456',
    })
  })

  test('a stored rejection wins even when the caller marks analytics allowed', () => {
    const cookies = new Map([
      [ANALYTICS_CONSENT_COOKIE, 'denied'],
      ['datafast_visitor_id', 'visitor-123'],
      ['datafast_session_id', 'session-456'],
    ])
    expect(dataFastSessionFromCookies((name) => cookies.get(name), true)).toBeNull()
  })

  test('ignores retained attribution cookies after an opt-out', () => {
    const cookies = new Map([
      [ANALYTICS_CONSENT_COOKIE, 'denied'],
      ['datafast_visitor_id', 'visitor-123'],
      ['datafast_session_id', 'session-456'],
    ])

    expect(dataFastSessionFromCookies((name) => cookies.get(name))).toBeNull()
  })

  test('returns null when reading cookies throws', () => {
    expect(
      dataFastSessionFromCookies(() => {
        throw new Error('blocked cookies')
      }),
    ).toBeNull()
  })
})
