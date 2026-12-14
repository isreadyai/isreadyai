import type { Metadata } from 'next'
import { SITE_NAME } from '@/lib/site'

/** Indexable page metadata. The document title still uses the root `%s — isready.ai` template. */
export function indexablePageMetadata(input: {
  title: string
  description: string
  path: string
  absoluteTitle?: boolean
}): Metadata {
  const socialTitle = input.absoluteTitle === true ? input.title : `${input.title} — ${SITE_NAME}`
  return {
    title: input.absoluteTitle === true ? { absolute: input.title } : input.title,
    description: input.description,
    alternates: { canonical: input.path },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: socialTitle,
      description: input.description,
      url: input.path,
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description: input.description,
    },
  }
}

/** noindex page. Canonical is this path, never the homepage. */
export function privatePageMetadata(input: {
  title: string
  path: string
  follow: boolean
}): Metadata {
  return {
    title: input.title,
    alternates: { canonical: input.path },
    robots: { index: false, follow: input.follow },
  }
}
