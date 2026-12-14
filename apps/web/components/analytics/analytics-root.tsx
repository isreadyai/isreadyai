'use client'

import { useEffect, type ReactNode } from 'react'
import { DataFastAnalytics } from '@/components/analytics/datafast-analytics'
import { CookieConsent } from '@/components/consent/cookie-consent'
import {
  ANALYTICS_CONSENT_EVENT,
  analyticsScriptPlan,
  cloudflareBeaconToLoad,
  googleTagManagerToLoad,
  restoreAnalyticsConsent,
  type TConsentRegion,
} from '@/lib/analytics-consent'
import {
  bindAnalyticsRegion,
  clientAnalyticsAllowed,
  denyAnalyticsStorage,
  loadCloudflareBeacon,
  loadGoogleTagManager,
  removeCloudflareBeacon,
} from '@/lib/funnel'

/** Binds the server region during render, then loads analytics only when it is allowed. */
export function AnalyticsRoot({
  region,
  gtmId,
  beaconToken,
  serverInjectedGtm,
  serverInjectedBeacon,
  showChooser,
  children,
}: {
  region: TConsentRegion
  gtmId: string
  beaconToken: string
  serverInjectedGtm: boolean
  serverInjectedBeacon: boolean
  showChooser: boolean
  children: ReactNode
}) {
  bindAnalyticsRegion(region)

  useEffect(() => {
    const sync = (): void => {
      restoreAnalyticsConsent()
      if (!clientAnalyticsAllowed()) {
        denyAnalyticsStorage()
        removeCloudflareBeacon()
        return
      }
      const plan = analyticsScriptPlan(true)
      const gtm = googleTagManagerToLoad(plan, gtmId)
      if (gtm !== null && !serverInjectedGtm) {
        loadGoogleTagManager(gtm)
      }
      const token = cloudflareBeaconToLoad(plan, beaconToken)
      if (token !== null && !serverInjectedBeacon) {
        loadCloudflareBeacon(token)
      }
    }

    sync()
    window.addEventListener(ANALYTICS_CONSENT_EVENT, sync)
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, sync)
  }, [beaconToken, gtmId, serverInjectedBeacon, serverInjectedGtm])

  return (
    <>
      <DataFastAnalytics />
      {children}
      {showChooser ? <CookieConsent region={region} /> : null}
    </>
  )
}
