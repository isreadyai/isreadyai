import { describe, expect, test } from 'bun:test'
import { GITHUB_URL, SITE_URL } from '@/lib/site'
import { organizationNode, researchDatasetNode, websiteNode } from './json-ld'

describe('organizationNode', () => {
  test('keeps the homepage Organization shape', () => {
    expect(organizationNode()).toEqual({
      '@type': 'Organization',
      '@id': `${SITE_URL}/#org`,
      name: 'isready.ai',
      url: SITE_URL,
      logo: `${SITE_URL}/icon.svg`,
      sameAs: [GITHUB_URL],
    })
  })
})

describe('websiteNode', () => {
  test('references the Organization as publisher', () => {
    const node = websiteNode()
    expect(node['@type']).toBe('WebSite')
    expect(node['@id']).toBe(`${SITE_URL}/#website`)
    expect(node.publisher).toEqual({ '@id': organizationNode()['@id'] })
  })
})

describe('researchDatasetNode', () => {
  test('publishes the typed creator and site terms with the dataset', () => {
    const node = researchDatasetNode({
      name: 'AI readiness scan statistics',
      description: 'Scores across public pages',
      from: '2026-06-22',
      to: '2026-12-07',
      variableMeasured: ['Median score'],
    })

    expect(node).toMatchObject({
      '@type': 'Dataset',
      creator: { '@type': 'Organization', name: 'isready.ai', '@id': `${SITE_URL}/#org` },
      license: `${SITE_URL}/terms-and-conditions`,
      temporalCoverage: '2026-06-22/2026-12-07',
    })
  })
})
