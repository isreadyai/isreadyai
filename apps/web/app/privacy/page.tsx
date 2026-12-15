import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { LegalPage } from '@/components/legal-page'
import { privatePageMetadata } from '@/lib/page-metadata'
import { privacyContent } from './content'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('legal')
  return privatePageMetadata({ title: t('privacyTitle'), path: '/privacy', follow: true })
}

export default function PrivacyPage() {
  return <LegalPage {...privacyContent} />
}
