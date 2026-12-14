import { describe, expect, test } from 'bun:test'
import {
  analyticsAllowed,
  analyticsScriptPlan,
  cloudflareBeaconToLoad,
  consentRegion,
  googleTagManagerToLoad,
  requestAnalyticsDecision,
  visitorCountry,
} from './analytics-consent'

const GTM_ID = 'GTM-WJJTSN8T'
const BEACON = 'beacon-token'

describe('consent region', () => {
  test.each(['DE', 'FR', 'IS', 'LI', 'NO', 'GB', 'CH', 'de'])(
    '%s asks before analytics',
    (country) => {
      expect(consentRegion(country)).toBe('opt-in')
    },
  )

  test.each(['US', 'JP'])('%s may load analytics until an opt-out', (country) => {
    expect(consentRegion(country)).toBe('opt-out')
  })

  test.each([null, undefined, '', '  ', 'XX', 'T1'])('%j asks first', (country) => {
    expect(consentRegion(country)).toBe('opt-in')
  })

  test('prefers CF-IPCountry over the Vercel country header', () => {
    const country = visitorCountry({
      get(name) {
        if (name === 'cf-ipcountry') {
          return 'DE'
        }
        if (name === 'x-vercel-ip-country') {
          return 'US'
        }
        return null
      },
    })
    expect(country).toBe('DE')
    expect(consentRegion(country)).toBe('opt-in')
  })

  test('falls back to x-vercel-ip-country when Cloudflare sends no country', () => {
    const country = visitorCountry({
      get(name) {
        return name === 'x-vercel-ip-country' ? 'US' : null
      },
    })
    expect(consentRegion(country)).toBe('opt-out')
  })
})

describe('analytics scripts before Accept', () => {
  test('an opt-in country loads none of the analytics scripts before Accept', () => {
    const allowed = analyticsAllowed({ region: 'opt-in', choice: null, gpc: false })
    const plan = analyticsScriptPlan(allowed)
    expect(plan).toEqual({
      googleTagManager: false,
      dataFast: false,
      cloudflareBeacon: false,
    })
    expect(googleTagManagerToLoad(plan, GTM_ID)).toBeNull()
    expect(cloudflareBeaconToLoad(plan, BEACON)).toBeNull()
  })

  test('Accept in an opt-in country loads analytics scripts and skips an empty beacon token', () => {
    const allowed = analyticsAllowed({ region: 'opt-in', choice: 'granted', gpc: false })
    const plan = analyticsScriptPlan(allowed)
    expect(googleTagManagerToLoad(plan, GTM_ID)).toBe(GTM_ID)
    expect(cloudflareBeaconToLoad(plan, BEACON)).toBe(BEACON)
    expect(cloudflareBeaconToLoad(plan, '  ')).toBeNull()
    expect(plan.dataFast).toBe(true)
  })

  test('Reject leaves analytics scripts off', () => {
    const allowed = analyticsAllowed({ region: 'opt-out', choice: 'denied', gpc: false })
    expect(googleTagManagerToLoad(analyticsScriptPlan(allowed), GTM_ID)).toBeNull()
  })

  test('a Global Privacy Control signal is an opt-out until Accept', () => {
    expect(analyticsAllowed({ region: 'opt-out', choice: null, gpc: true })).toBe(false)
    expect(analyticsAllowed({ region: 'opt-out', choice: 'granted', gpc: true })).toBe(true)
  })

  test('reads the decision from the country header, the consent cookie, and GPC', () => {
    const decision = requestAnalyticsDecision(
      (name) => (name === 'cf-ipcountry' ? 'IT' : name === 'sec-gpc' ? '1' : null),
      () => undefined,
    )
    expect(decision.region).toBe('opt-in')
    expect(decision.allowed).toBe(false)
    expect(googleTagManagerToLoad(analyticsScriptPlan(decision.allowed), GTM_ID)).toBeNull()
  })
})
