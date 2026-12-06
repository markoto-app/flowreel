// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// The self-test's fixture app: a few static pages on 127.0.0.1, on an
// ephemeral port, each provoking one thing the recorder must notice.

import http from 'node:http'
import type { AddressInfo } from 'node:net'

const layout = (title: string, body: string, extraHead = ''): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
  body { margin: 0; padding: 24px; background: #fff; color: #111; }
  @media (prefers-color-scheme: dark) { body { background: #121212; color: #eee; } }
  button, input { font: inherit; padding: 8px 12px; }
  .secret { position: absolute; top: 100px; left: 100px; width: 200px; height: 40px; background: #0a0; color: #fff; }
  .card { margin-top: 160px; padding: 12px; border: 1px solid #888; }
</style>
${extraHead}
</head>
<body>
<main>
${body}
</main>
</body>
</html>`

const pages: Record<string, string> = {
  '/': layout(
    'Home',
    `<h1>Fixture app</h1>
<div class="secret" data-flowreel-mask>jane.doe@example.org</div>
<div class="card">
  <label for="name">Your name</label>
  <input id="name" name="name">
  <a id="details" href="/details?id=abc123&amp;token=secret">Open details</a>
  <button id="menu" title="More">Menu</button>
</div>`
  ),
  '/details': layout(
    'Details',
    '<h1>Details</h1><p id="status">Everything is fine.</p><p class="card">Details card</p>'
  ),
  '/broken-api': layout(
    'Broken API',
    `<h1>Save</h1><button id="save">Save</button><p id="result"></p>
<script>
document.getElementById('save').addEventListener('click', async () => {
  const r = await fetch('/api/fail', { method: 'POST' })
  document.getElementById('result').textContent = 'Status ' + r.status
})
</script>`
  ),
  '/outage': layout(
    'Outage',
    `<h1>Generate</h1><button id="generate">Generate</button><p id="result"></p>
<script>
document.getElementById('generate').addEventListener('click', async () => {
  const r = await fetch('/api/provider', { method: 'POST' })
  document.getElementById('result').textContent = 'Status ' + r.status
})
</script>`
  ),
  '/throws': layout(
    'Throws',
    `<h1>Throws</h1><button id="boom">Boom</button>
<script>
document.getElementById('boom').addEventListener('click', () => {
  setTimeout(() => { throw new Error('boom from the fixture app') }, 0)
})
</script>`
  ),
  '/banner': layout(
    'Banner',
    `<h1>Banner</h1><button id="save">Save</button><div id="slot"></div>
<script>
document.getElementById('save').addEventListener('click', () => {
  const div = document.createElement('div')
  div.className = 'error-banner'
  div.setAttribute('role', 'alert')
  div.textContent = 'Could not save'
  document.getElementById('slot').appendChild(div)
})
</script>`
  ),
  '/animate': layout(
    'Animate',
    `<h1>Animate</h1><button id="open">Open</button>
<div id="panel" style="position:absolute;top:200px;left:40px;width:300px;height:120px;background:rgb(0,0,255);opacity:0;transition:opacity 900ms linear"></div>
<div style="position:absolute;top:360px;left:40px;width:24px;height:24px;border-radius:50%;background:#888;animation:spin 1s linear infinite"></div>
<style>@keyframes spin { to { transform: rotate(360deg) } }</style>
<script>
document.getElementById('open').addEventListener('click', () => {
  document.getElementById('panel').style.opacity = '1'
})
</script>`
  ),
  '/contrast': layout(
    'Contrast',
    '<h1>Contrast</h1><p id="faint" style="color:#ddd;background:#fff">Barely readable text</p>'
  )
}

export interface FixtureApp {
  url: string
  close: () => Promise<void>
}

export async function startFixtureApp(): Promise<FixtureApp> {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (url.pathname === '/api/fail') {
      res.writeHead(500, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'internal' }))
      return
    }
    if (url.pathname === '/api/provider') {
      res.writeHead(503, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'provider/unavailable' }))
      return
    }
    const page = pages[url.pathname]
    if (page === undefined) {
      res.writeHead(404, { 'content-type': 'text/plain' })
      res.end('not found')
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(page)
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections()
        server.close(error => {
          if (error) reject(error)
          else resolve()
        })
      })
  }
}
