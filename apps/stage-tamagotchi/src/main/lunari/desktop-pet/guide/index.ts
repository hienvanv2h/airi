import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import type { DesktopPetGuideLanguage } from '../../../../shared/lunari/desktop-pet'

import { createServer } from 'node:http'

import rehypeStringify from 'rehype-stringify'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'

import { unified } from 'unified'

import en from './en.md?raw'
import vi from './vi.md?raw'

const GUIDES: Record<DesktopPetGuideLanguage, string> = { en, vi }

const STYLE = `
:root { color-scheme: light dark; }
body {
  max-width: 42rem; margin: 0 auto; padding: 3rem 1.5rem 5rem;
  font: 1rem/1.7 system-ui, sans-serif;
  color: light-dark(#262626, #d4d4d4); background: light-dark(#fff, #121212);
}
h1 { font-size: 2rem; font-weight: 500; margin: 0 0 .5rem; }
h2 { font-size: 1.3rem; font-weight: 600; margin: 2.5rem 0 .5rem; }
h1, h2, strong { color: light-dark(#0a0a0a, #fafafa); }
li { margin: .3rem 0; }
a { color: light-dark(#0e7490, #22d3ee); }
code { padding: .1em .35em; border-radius: .3em; background: light-dark(#f5f5f5, #262626); }
`

/** Turns the Markdown of a guide into a whole page. Its first line is the heading that also names the tab. */
export async function renderGuide(language: DesktopPetGuideLanguage) {
  const markdown = GUIDES[language]
  const title = markdown.split('\n', 1)[0].replace('# ', '').trim()
  const body = await unified().use(remarkParse).use(remarkRehype).use(rehypeStringify).process(markdown)
  return `<!doctype html>
<html lang="${language}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title} · AIRI</title>
<style>${STYLE}</style>
<body>
${body}
</body>
</html>`
}

/**
 * Opens the user guide in the browser of the user, without a network.
 *
 * NOTICE:
 * A server on the loopback address hands out the pages. Opening an `.html` file instead starts the program that Windows
 * ties to the extension, which on the computer of a developer is often an editor.
 *
 * @param openUrl - Opens a URL in the default browser.
 */
export function createGuide(openUrl: (url: string) => Promise<void>) {
  let started: Promise<Server> | undefined

  function start() {
    return new Promise<Server>((resolve, reject) => {
      const server = createServer(async (request, response) => {
        const language = request.url?.slice(1)
        if (request.method !== 'GET' || (language !== 'en' && language !== 'vi')) {
          response.writeHead(404).end()
          return
        }
        response.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'content-security-policy': 'default-src \'none\'; style-src \'unsafe-inline\'',
        })
        response.end(await renderGuide(language))
      })
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => resolve(server))
    })
  }

  return {
    async open(language: DesktopPetGuideLanguage) {
      // The first click starts the server. A start that failed may be tried again.
      started ??= start().catch((error) => {
        started = undefined
        throw error
      })
      const { port } = (await started).address() as AddressInfo
      await openUrl(`http://127.0.0.1:${port}/${language}`)
    },
    dispose() {
      void started?.then((server) => {
        server.close()
        server.closeAllConnections()
      }, () => {})
      started = undefined
    },
  }
}
