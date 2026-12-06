// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
// @vitest-environment happy-dom
import { createApp, h, nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { sampleManifest } from './samples.js'

const lang = ref('de-CH')
const isDark = ref(true)
vi.mock('vitepress', () => ({ useData: () => ({ lang, isDark }) }))

const { enhanceAppWithFlowPlayer } = await import('../src/vitepress/index.js')

describe('enhanceAppWithFlowPlayer', () => {
  it("registers FlowPlayer with the page's language, dark mode and routes", async () => {
    const requested: string[] = []
    const index = {
      version: 1,
      slug: 'share',
      title: 'Share',
      variants: [
        { locale: 'de-CH', variant: 'dark-desktop', theme: 'dark', form: 'desktop' },
        { locale: 'de-CH', variant: 'light-desktop', theme: 'light', form: 'desktop' }
      ]
    }
    const fetchJson = (url: string): Promise<unknown> => {
      requested.push(url)
      if (url.endsWith('index.json')) return Promise.resolve(index)
      return Promise.resolve({ ...sampleManifest(), locale: 'de-CH', variant: 'dark-desktop' })
    }
    const el = document.createElement('div')
    document.body.appendChild(el)
    const app = createApp({
      render: () =>
        h('div', [h(app.component('FlowPlayer') as never, { id: 'share', lazy: false, form: 'desktop', fetchJson })])
    })
    enhanceAppWithFlowPlayer(app, { routes: { comment: '/guide/comment' }, strings: { de: { next: 'Weiter' } } })
    app.mount(el)
    for (let i = 0; i < 5; i++) {
      await Promise.resolve()
      await nextTick()
    }
    expect(requested).toEqual(['/flows/share/index.json', '/flows/share/de-CH/dark-desktop/manifest.json'])
    expect(el.querySelector('[aria-label="Weiter"]')).not.toBeNull()
    el.querySelector('.flowreel-player')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    await nextTick()
    expect(el.querySelector('.flowreel-next')?.getAttribute('href')).toBe('/guide/comment')
    app.unmount()
  })
})
