import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { headers, cookies } from 'next/headers'
import Script from 'next/script'
import { GoogleTagManager } from '@next/third-parties/google'
import { AnalyticsRoot } from '@/components/analytics/analytics-root'
import { ScrollToTopButton } from '@/components/scroll-to-top-button'
import { Toaster } from '@/components/ui/toast'
import { EnsureSession } from '@/components/auth/ensure-session'
import {
  analyticsScriptPlan,
  cloudflareBeaconToLoad,
  googleTagManagerToLoad,
  requestAnalyticsDecision,
} from '@/lib/analytics-consent'
import { CF_WEB_ANALYTICS_TOKEN, GTM_ID, SITE_URL } from '@/lib/site'
import './globals.css'

// MARK: - Metadata

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('site')
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: `${t('name')} — ${t('tagline')}`,
      template: `%s — ${t('name')}`,
    },
    description: t('description'),
    keywords: [
      'AI readiness',
      'LLM SEO',
      'GEO',
      'generative engine optimization',
      'GPTBot',
      'ClaudeBot',
      'AI crawler',
      'llms.txt',
      'AI visibility',
    ],
    alternates: { canonical: '/' },
    openGraph: {
      type: 'website',
      siteName: t('name'),
      title: `${t('name')} — ${t('tagline')}`,
      description: t('description'),
      url: SITE_URL,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${t('name')} — ${t('tagline')}`,
      description: t('description'),
    },
    robots: { index: true, follow: true },
  }
}

export const viewport: Viewport = {
  themeColor: '#161613',
  width: 'device-width',
  initialScale: 1,
}

// MARK: - Root layout

export default async function RootLayout({ children }: { children: ReactNode }) {
  const messages = await getMessages()
  const headerStore = await headers()
  const cookieStore = await cookies()
  const decision = requestAnalyticsDecision(
    (name) => headerStore.get(name),
    (name) => cookieStore.get(name)?.value,
  )
  const plan = analyticsScriptPlan(decision.allowed)
  const gtmToLoad = googleTagManagerToLoad(plan, GTM_ID)
  const beaconToLoad = cloudflareBeaconToLoad(plan, CF_WEB_ANALYTICS_TOKEN)
  const showChooser = GTM_ID !== '' || CF_WEB_ANALYTICS_TOKEN !== ''

  return (
    <html
      lang="en"
      className={`dark ${GeistSans.variable} ${GeistMono.variable}`}
      data-theme="dark"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      {gtmToLoad !== null ? (
        <>
          {/* Consent Mode v2 defaults — must run before GTM loads. Ads stay denied. */}
          <Script id="consent-default" strategy="beforeInteractive">
            {`window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted',functionality_storage:'granted',security_storage:'granted'})`}
          </Script>
          <GoogleTagManager gtmId={gtmToLoad} />
        </>
      ) : null}
      {beaconToLoad !== null ? (
        <Script
          id="isready-cf-beacon"
          src="https://static.cloudflareinsights.com/beacon.min.js"
          strategy="afterInteractive"
          data-cf-beacon={JSON.stringify({ token: beaconToLoad })}
        />
      ) : null}
      <body className="bg-site-background text-site-text min-h-dvh antialiased">
        <NextIntlClientProvider messages={messages}>
          <AnalyticsRoot
            region={decision.region}
            gtmId={GTM_ID}
            beaconToken={CF_WEB_ANALYTICS_TOKEN}
            serverInjectedGtm={gtmToLoad !== null}
            serverInjectedBeacon={beaconToLoad !== null}
            showChooser={showChooser}
          >
            <EnsureSession />
            {children}
            <ScrollToTopButton />
            <Toaster />
          </AnalyticsRoot>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
