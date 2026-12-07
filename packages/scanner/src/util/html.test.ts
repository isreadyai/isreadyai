import { describe, expect, test } from 'bun:test'
import { extractAnchors, extractLinkTags, htmlToText, stripNonContent } from './html.ts'

describe('extractAnchors', () => {
  test('reads href and collapsed visible text', () => {
    const anchors = extractAnchors('<a href="/docs">  Read   <b>the</b>\n docs </a>')
    expect(anchors).toEqual([{ href: '/docs', text: 'Read the docs', label: '' }])
  })

  test('tolerates single-quoted, unquoted and uppercase attributes', () => {
    const anchors = extractAnchors(
      `<A HREF='/a'>One</A><a href=/b>Two</a><a class=x href="/c">Three</a>`,
    )
    expect(anchors.map((a) => a.href)).toEqual(['/a', '/b', '/c'])
    expect(anchors.map((a) => a.text)).toEqual(['One', 'Two', 'Three'])
  })

  test('label prefers aria-label, then title, then inner img alt', () => {
    const anchors = extractAnchors(
      `<a href="/1" aria-label="Home" title="T"></a>
       <a href="/2" title="Profile"></a>
       <a href="/3"><img src="x.png" alt="Logo"></a>
       <a href="/4"><svg></svg></a>`,
    )
    expect(anchors.map((a) => a.label)).toEqual(['Home', 'Profile', 'Logo', ''])
  })

  test('skips anchors without href and ignores abbr/address tags', () => {
    const anchors = extractAnchors('<a name="top">x</a><abbr>y</abbr><address>z</address>')
    expect(anchors).toEqual([])
  })
})

describe('extractLinkTags', () => {
  test('reads rel, type and href with any quoting', () => {
    const tags = extractLinkTags(
      `<link rel="alternate" type="application/rss+xml" href="/feed.xml">
       <LINK REL=stylesheet HREF='/a.css' />`,
    )
    expect(tags).toEqual([
      { rel: 'alternate', type: 'application/rss+xml', href: '/feed.xml' },
      { rel: 'stylesheet', type: '', href: '/a.css' },
    ])
  })

  test('returns empty strings for missing attributes', () => {
    expect(extractLinkTags('<link>')).toEqual([{ rel: '', type: '', href: '' }])
  })
})

describe('stripNonContent', () => {
  test('removes a plain script block and a style block for both replacements', () => {
    expect(stripNonContent('<script>alert(1)</script>', ' ')).toBe(' ')
    expect(stripNonContent('<script>alert(1)</script>', '')).toBe('')
    expect(stripNonContent('<style>body{}</style>', ' ')).toBe(' ')
    expect(stripNonContent('<style>body{}</style>', '')).toBe('')
  })

  test('treats spaced, newline, uppercase and attributed end tags as closing', () => {
    expect(stripNonContent('a<script>secret</script >b', '')).toBe('ab')
    expect(stripNonContent('a<script>secret</script\n>b', '')).toBe('ab')
    expect(stripNonContent('a<script>secret</SCRIPT>b', '')).toBe('ab')
    expect(stripNonContent('a<script>secret</script foo>b', '')).toBe('ab')
    expect(stripNonContent('a<style>secret</style >b', '')).toBe('ab')
  })

  test('removes comments closed by --> and by --!>', () => {
    expect(stripNonContent('a<!-- hidden -->b', '')).toBe('ab')
    expect(stripNonContent('a<!-- hidden --!>b', '')).toBe('ab')
  })

  test('removes a nested script fragment that re-forms a tag', () => {
    const result = stripNonContent('<scr<script></script>ipt>alert(1)</script>', '')
    expect(/<script/i.test(result)).toBe(false)
    expect(/<\/script/i.test(result)).toBe(false)
  })

  test('removes several blocks and keeps surrounding markup', () => {
    const html =
      '<div>Hello</div><script>x</script><p>World</p><style>y</style><!--z--><span>End</span>'
    expect(stripNonContent(html, '')).toBe('<div>Hello</div><p>World</p><span>End</span>')
    expect(stripNonContent(html, ' ')).toBe('<div>Hello</div> <p>World</p>  <span>End</span>')
  })

  test('returns input without blocks unchanged', () => {
    const html = '<div><p>Hello <b>there</b></p></div>'
    expect(stripNonContent(html, '')).toBe(html)
    expect(stripNonContent(html, ' ')).toBe(html)
  })

  test('removes a comment that contains a script tag and keeps the following text', () => {
    expect(stripNonContent('<!-- <script> -->visible text', '')).toBe('visible text')
    expect(stripNonContent('<!-- <script> -->visible text', ' ')).toBe(' visible text')
  })
})

describe('htmlToText', () => {
  test('drops a script whose end tag contains whitespace', () => {
    expect(htmlToText('<p>Hi</p><script>var x="<b>";</script ><p>there</p>')).toBe('Hi there')
  })

  test('drops a comment that contains a script tag and keeps the following text', () => {
    expect(htmlToText('<!-- <script> -->visible text')).toBe('visible text')
  })
})
