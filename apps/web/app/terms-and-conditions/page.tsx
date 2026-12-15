import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { LegalPage } from '@/components/legal-page'
import { privatePageMetadata } from '@/lib/page-metadata'
import { termsContent } from './content'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('legal')
  return privatePageMetadata({
    title: t('termsTitle'),
    path: '/terms-and-conditions',
    follow: true,
  })
}

export default function TermsPage() {
  return <LegalPage {...termsContent} />
}
