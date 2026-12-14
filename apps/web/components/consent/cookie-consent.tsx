'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import {
  restoreAnalyticsConsent,
  type TAnalyticsConsent,
  type TConsentRegion,
  writeAnalyticsConsent,
} from '@/lib/analytics-consent'

// MARK: - Cookie consent (Google Consent Mode v2)

const REOPEN_EVENT = 'open-cookie-consent'

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void
  }
}

function updateConsent(choice: TAnalyticsConsent): void {
  window.gtag?.('consent', 'update', {
    analytics_storage: choice,
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
}

/** Footer entry point to re-open the banner after a choice was made. */
export function CookiePreferencesLink({ className }: { className?: string }) {
  const t = useTranslations('footer')
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new Event(REOPEN_EVENT))}
    >
      {t('cookies')}
    </button>
  )
}

export function CookieConsent({ region }: { region: TConsentRegion }) {
  const t = useTranslations('cookies')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const stored = restoreAnalyticsConsent()
    if (region === 'opt-in' && stored === null) {
      setOpen(true)
    } else if (stored !== null) {
      updateConsent(stored)
    }
    const reopen = () => setOpen(true)
    window.addEventListener(REOPEN_EVENT, reopen)
    return () => window.removeEventListener(REOPEN_EVENT, reopen)
  }, [region])

  function choose(choice: TAnalyticsConsent): void {
    writeAnalyticsConsent(choice)
    updateConsent(choice)
    setOpen(false)
  }

  if (!open) {
    return null
  }
  return (
    <aside
      aria-label={t('title')}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-xl border border-site-border bg-site-background/95 p-4 shadow-lg backdrop-blur sm:inset-x-auto sm:right-4 sm:left-auto sm:w-[28rem]"
    >
      <p className="text-site-muted text-sm">
        {t('body')}{' '}
        <Link href="/privacy" className="text-site-text underline underline-offset-2">
          {t('privacy')}
        </Link>{' '}
        ·{' '}
        <Link href="/terms-and-conditions" className="text-site-text underline underline-offset-2">
          {t('terms')}
        </Link>
      </p>
      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => choose('denied')}
          className="text-site-muted hover:text-site-text rounded-lg px-3 py-1.5 text-sm transition-colors"
        >
          {t('reject')}
        </button>
        <button
          type="button"
          onClick={() => choose('granted')}
          className="bg-site-accent text-site-background rounded-lg px-3 py-1.5 text-sm font-medium"
        >
          {t('accept')}
        </button>
      </div>
    </aside>
  )
}
