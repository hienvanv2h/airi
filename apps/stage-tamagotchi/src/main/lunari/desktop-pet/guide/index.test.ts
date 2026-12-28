import { afterEach, describe, expect, it } from 'vitest'

import { createGuide } from '.'

describe('createGuide', () => {
  const urls: string[] = []
  const guide = createGuide(async (url) => {
    urls.push(url)
  })
  afterEach(() => {
    guide.dispose()
    urls.length = 0
  })

  it('serves each language as a page that links to the other', async () => {
    await guide.open('vi')
    await guide.open('en')
    const [vi, en] = await Promise.all(urls.map(url => fetch(url).then(response => response.text())))
    expect(new URL(urls[0]).port).toBe(new URL(urls[1]).port)
    expect(vi).toContain('<h1>Nhân vật trên desktop</h1>')
    expect(vi).toContain('<a href="en">')
    expect(en).toContain('<title>Desktop companion · AIRI</title>')
    expect(en).toContain('<a href="vi">')
  })

  it('serves nothing else', async () => {
    await guide.open('en')
    const other = await fetch(new URL('/../package.json', urls[0]))
    expect(other.status).toBe(404)
  })
})
