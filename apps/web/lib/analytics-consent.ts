export const ANALYTICS_CONSENT_COOKIE = 'isready-cookie-consent'
export const ANALYTICS_CONSENT_EVENT = 'isready-analytics-consent-change'

export type TAnalyticsConsent = 'granted' | 'denied'

export function readAnalyticsConsent(): TAnalyticsConsent | null {
  try {
    const stored = document.cookie
      .split('; ')
      .find((cookie) => cookie.startsWith(`${ANALYTICS_CONSENT_COOKIE}=`))
      ?.slice(ANALYTICS_CONSENT_COOKIE.length + 1)
    return stored === 'granted' || stored === 'denied' ? stored : null
  } catch {
    return null
  }
}

export function restoreAnalyticsConsent(): TAnalyticsConsent | null {
  const current = readAnalyticsConsent()
  if (current !== null) {
    return current
  }

  try {
    const previous = localStorage.getItem(ANALYTICS_CONSENT_COOKIE)
    if (previous === 'granted' || previous === 'denied') {
      writeAnalyticsConsent(previous)
      return previous
    }
  } catch {}
  return null
}

export function writeAnalyticsConsent(choice: TAnalyticsConsent): void {
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${ANALYTICS_CONSENT_COOKIE}=${choice}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
  } catch {}
  try {
    localStorage.removeItem(ANALYTICS_CONSENT_COOKIE)
  } catch {}
  window.dispatchEvent(new CustomEvent(ANALYTICS_CONSENT_EVENT, { detail: { choice } }))
}

// MARK: - Country consent

export type TConsentRegion = 'opt-in' | 'opt-out'

/** EU-27, EEA (IS, LI, NO), the UK (GB), and Switzerland. Cloudflare uses GR, not EL. */
const OPT_IN_COUNTRIES = new Set([
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
  'IS',
  'LI',
  'NO',
  'GB',
  'CH',
])

export interface IAnalyticsDecision {
  region: TConsentRegion
  choice: TAnalyticsConsent | null
  gpc: boolean
  allowed: boolean
}

export interface IAnalyticsScriptPlan {
  googleTagManager: boolean
  dataFast: boolean
  cloudflareBeacon: boolean
}

/**
 * Missing, blank, XX, and T1 ask first. Cloudflare sends XX when it cannot
 * place the visitor and T1 for Tor. A known country outside the opt-in set
 * may load analytics until the visitor opts out.
 */
export function consentRegion(country: string | null | undefined): TConsentRegion {
  const code = country?.trim().toUpperCase() ?? ''
  if (code === '' || code === 'XX' || code === 'T1') {
    return 'opt-in'
  }
  return OPT_IN_COUNTRIES.has(code) ? 'opt-in' : 'opt-out'
}

/**
 * Production answers with `server: cloudflare`, so CF-IPCountry is the visitor.
 * `x-vercel-ip-country` is the connecting edge when Cloudflare sits in front,
 * and is only the fallback when the Cloudflare header is absent.
 */
export function visitorCountry(headerList: { get(name: string): string | null }): string | null {
  const cloudflare = headerList.get('cf-ipcountry')?.trim() ?? ''
  if (cloudflare !== '') {
    return cloudflare
  }
  const vercel = headerList.get('x-vercel-ip-country')?.trim() ?? ''
  return vercel === '' ? null : vercel
}

/** Explicit Accept wins. Explicit Reject wins. Otherwise GPC, then the region default. */
export function analyticsAllowed(input: {
  region: TConsentRegion
  choice: TAnalyticsConsent | null
  gpc: boolean
}): boolean {
  if (input.choice === 'denied') {
    return false
  }
  if (input.choice === 'granted') {
    return true
  }
  if (input.gpc) {
    return false
  }
  return input.region === 'opt-out'
}

export function analyticsScriptPlan(allowed: boolean): IAnalyticsScriptPlan {
  return {
    googleTagManager: allowed,
    dataFast: allowed,
    cloudflareBeacon: allowed,
  }
}

export function googleTagManagerToLoad(plan: IAnalyticsScriptPlan, gtmId: string): string | null {
  const id = gtmId.trim()
  if (!plan.googleTagManager || id === '') {
    return null
  }
  return id
}

export function cloudflareBeaconToLoad(plan: IAnalyticsScriptPlan, token: string): string | null {
  const value = token.trim()
  if (!plan.cloudflareBeacon || value === '') {
    return null
  }
  return value
}

export function requestAnalyticsDecision(
  getHeader: (name: string) => string | null,
  getCookie: (name: string) => string | undefined,
): IAnalyticsDecision {
  const region = consentRegion(visitorCountry({ get: getHeader }))
  const raw = getCookie(ANALYTICS_CONSENT_COOKIE)
  const choice = raw === 'granted' || raw === 'denied' ? raw : null
  const gpc = getHeader('sec-gpc') === '1'
  return {
    region,
    choice,
    gpc,
    allowed: analyticsAllowed({ region, choice, gpc }),
  }
}
