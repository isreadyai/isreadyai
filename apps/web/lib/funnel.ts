'use client'

import {
  analyticsAllowed,
  readAnalyticsConsent,
  type TConsentRegion,
} from '@/lib/analytics-consent'
import { getDataFast, isDataFastEnabledForCurrentHost } from '@/lib/datafast'

// MARK: - Client funnel events (GA4 via the existing gtag, plus DataFast)

const FUNNEL_EVENTS = ['scan_started', 'report_viewed', 'pricing_clicked'] as const
export type TFunnelEvent = (typeof FUNNEL_EVENTS)[number]

declare global {
  interface Window {
    dataLayer?: unknown[]
  }
  interface Navigator {
    globalPrivacyControl?: boolean
  }
}

let region: TConsentRegion = 'opt-in'

function gtag(): void {
  // gtag.js reads the Arguments object, not a rest array.
  window.dataLayer?.push(arguments)
}

/** Called during render so child effects see the server region, not the opt-in default. */
export function bindAnalyticsRegion(next: TConsentRegion): void {
  region = next
}

export function clientAnalyticsAllowed(): boolean {
  const choice = typeof document === 'undefined' ? null : readAnalyticsConsent()
  const gpc = typeof navigator !== 'undefined' && navigator.globalPrivacyControl === true
  return analyticsAllowed({ region, choice, gpc })
}

export function trackFunnelEvent(name: TFunnelEvent): void {
  if (!clientAnalyticsAllowed()) {
    return
  }
  window.gtag?.('event', name)
  if (!isDataFastEnabledForCurrentHost()) {
    return
  }
  void getDataFast()
    .then((client) => client?.track(name))
    .catch(() => undefined)
}

export function loadGoogleTagManager(gtmId: string): void {
  if (document.getElementById('isready-gtm') !== null) {
    return
  }
  window.dataLayer = window.dataLayer ?? []
  window.gtag ??= gtag
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'granted',
    functionality_storage: 'granted',
    security_storage: 'granted',
  })
  window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
  const script = document.createElement('script')
  script.id = 'isready-gtm'
  script.async = true
  script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`
  document.head.appendChild(script)
}

export function loadCloudflareBeacon(token: string): void {
  if (document.getElementById('isready-cf-beacon') !== null) {
    return
  }
  const script = document.createElement('script')
  script.id = 'isready-cf-beacon'
  script.defer = true
  script.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  script.dataset.cfBeacon = JSON.stringify({ token })
  document.head.appendChild(script)
}

export function removeCloudflareBeacon(): void {
  document.getElementById('isready-cf-beacon')?.remove()
}

export function denyAnalyticsStorage(): void {
  window.gtag?.('consent', 'update', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
}
