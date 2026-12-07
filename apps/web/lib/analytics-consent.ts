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
