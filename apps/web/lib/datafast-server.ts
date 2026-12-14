import { ANALYTICS_CONSENT_COOKIE } from './analytics-consent'

// MARK: - DataFast server-side attribution helpers

export const DATAFAST_WEBSITE_ID = 'dfid_HsawmXCKgvdU04D9NsN2Z'

export interface IDataFastSession {
  visitorId: string
  sessionId: string
}

const DATAFAST_VISITOR_COOKIE = 'datafast_visitor_id'
const DATAFAST_SESSION_COOKIE = 'datafast_session_id'

/**
 * Reads DataFast's attribution cookies for Stripe Checkout metadata. Best-effort:
 * missing cookies, blocked storage, or framework cookie-read failures simply
 * disable revenue attribution for that checkout attempt.
 */
export function dataFastSessionFromCookies(
  read: (name: string) => string | undefined,
  allowed?: boolean,
): IDataFastSession | null {
  try {
    const choice = read(ANALYTICS_CONSENT_COOKIE)
    if (choice === 'denied') {
      return null
    }
    if (!(allowed ?? choice === 'granted')) {
      return null
    }
    const visitorId = read(DATAFAST_VISITOR_COOKIE)?.trim() ?? ''
    const sessionId = read(DATAFAST_SESSION_COOKIE)?.trim() ?? ''
    if (visitorId === '' || sessionId === '') {
      return null
    }
    return { visitorId, sessionId }
  } catch {
    return null
  }
}

/**
 * One custom DataFast event. Best-effort: a missing session, a bad URL, or a
 * network failure never throws and never blocks checkout or the webhook.
 */
export async function sendDataFastEvent(
  session: IDataFastSession | null,
  name: string,
  href: string,
): Promise<void> {
  if (session === null) {
    return
  }
  try {
    const url = new URL(href)
    await fetch('https://datafa.st/api/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        websiteId: DATAFAST_WEBSITE_ID,
        domain: url.hostname,
        visitorId: session.visitorId,
        sessionId: session.sessionId,
        href,
        referrer: null,
        type: 'custom',
        viewport: { width: 0, height: 0 },
        language: 'en',
        timezone: 'UTC',
        screenWidth: 0,
        screenHeight: 0,
        extraData: { eventName: name },
      }),
    })
  } catch {
    return
  }
}
