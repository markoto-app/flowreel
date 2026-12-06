// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createApp, h, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { enhanceAppWithFlowPlayer } from '../src/vitepress/index.js'
import { sampleManifest } from './samples.js'

const lang = ref('de-CH')
const isDark = ref(true)
const page = ref({ title: 'Ein Dokument teilen' })
const useData = () => ({ lang, isDark, page })

const index = {
  version: 1,
  slug: 'share',
  title: 'Share',
  variants: [{ locale: 'de', variant: 'light-desktop', theme: 'light', form: 'desktop' }]
}
const fetchSample = (url: string): Promise<unknown> =>
  Promise.resolve(url.endsWith('index.json') ? index : sampleManifest())

async function mountPlayer(
  options: Omit<Parameters<typeof enhanceAppWithFlowPlayer>[1], 'useData'>,
  props: Record<string, unknown> = {}
): Promise<{ el: HTMLElement; unmount: () => void }> {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const app = createApp({
    render: () =>
      h(app.component('FlowPlayer') as never, {
        id: 'share',
        lazy: false,
        form: 'desktop',
        fetchJson: fetchSample,
        ...props
      })
  })
  enhanceAppWithFlowPlayer(app, { useData, ...options })
  app.mount(el)
  for (let i = 0; i < 5; i++) {
    await Promise.resolve()
    await nextTick()
  }
  return {
    el,
    unmount: () => {
      app.unmount()
    }
  }
}
const labelOf = (el: HTMLElement): string | null =>
  el.querySelector('.flowreel-player')?.getAttribute('aria-label') ?? null

describe('enhanceAppWithFlowPlayer', () => {
  it("registers FlowPlayer with the page's language, dark mode and routes", async () => {
    const requested: string[] = []
    const resolved: [string, string][] = []
    // Published per language (`de`, `fr`); the page says `de-CH` and the fallback is `fr`.
    const index = {
      version: 1,
      slug: 'share',
      title: 'Share',
      variants: [
        { locale: 'de', variant: 'dark-desktop', theme: 'dark', form: 'desktop' },
        { locale: 'de', variant: 'light-desktop', theme: 'light', form: 'desktop' },
        { locale: 'fr', variant: 'dark-desktop', theme: 'dark', form: 'desktop' }
      ]
    }
    const fetchJson = (url: string): Promise<unknown> => {
      requested.push(url)
      if (url.endsWith('index.json')) return Promise.resolve(index)
      return Promise.resolve({ ...sampleManifest(), variant: 'dark-desktop' })
    }
    const el = document.createElement('div')
    document.body.appendChild(el)
    const app = createApp({
      render: () =>
        h('div', [h(app.component('FlowPlayer') as never, { id: 'share', lazy: false, form: 'desktop', fetchJson })])
    })
    enhanceAppWithFlowPlayer(app, {
      useData,
      fallbackLocale: 'fr',
      routes: (slug, locale) => {
        resolved.push([slug, locale])
        return `/${locale}/guide/${slug}`
      },
      strings: { de: { next: 'Weiter' } }
    })
    app.mount(el)
    for (let i = 0; i < 5; i++) {
      await Promise.resolve()
      await nextTick()
    }
    expect(requested).toEqual(['/flows/share/index.json', '/flows/share/de/dark-desktop/manifest.json'])
    expect(el.querySelector('[aria-label="Weiter"]')).not.toBeNull()
    el.querySelector('.flowreel-player')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    await nextTick()
    expect(el.querySelector('.flowreel-next')?.getAttribute('href')).toBe('/de-CH/guide/comment')
    expect(resolved.at(-1)).toEqual(['comment', 'de-CH'])
    app.unmount()
  })

  it("names the player after the page's title by default, overridable per embed and by option", async () => {
    const byPage = await mountPlayer({})
    expect(byPage.el.querySelector('.flowreel-controls')).not.toBeNull()
    expect(labelOf(byPage.el)).toBe('Ein Dokument teilen')
    byPage.unmount()
    const perEmbed = await mountPlayer({}, { title: 'Teilen, Schritt für Schritt' })
    expect(labelOf(perEmbed.el)).toBe('Teilen, Schritt für Schritt')
    perEmbed.unmount()
    // `title: 'flow'`: the manifest's (localised) flow title.
    const byFlow = await mountPlayer({ title: 'flow' })
    expect(labelOf(byFlow.el)).toBe('Share a document')
    byFlow.unmount()
  })

  it("picks strings by the page's full language, then its language", async () => {
    const strings = { 'de-CH': { next: 'Weiter (CH)' }, de: { next: 'Weiter' } }
    const swiss = await mountPlayer({ strings })
    expect(swiss.el.querySelector('[aria-label="Weiter (CH)"]')).not.toBeNull()
    // The built-in de-CH strings: no ß.
    swiss.el
      .querySelector('.flowreel-player')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await nextTick()
    expect(swiss.el.querySelector('.flowreel-zoom')?.getAttribute('aria-label')).toMatch(/^Schritt vergrössern/)
    swiss.unmount()
    lang.value = 'de-AT'
    const austrian = await mountPlayer({ strings })
    expect(austrian.el.querySelector('[aria-label="Weiter"]')).not.toBeNull()
    austrian.unmount()
    lang.value = 'de-CH'
  })

  it('refuses to register without useData', () => {
    const app = createApp({ render: () => null })
    expect(() => {
      enhanceAppWithFlowPlayer(app, {} as never)
    }).toThrow(/useData/)
  })
})

// VitePress's server build loads dependencies from node_modules with Node,
// where `import … from 'vitepress'` resolves to VitePress's Node API (no
// `useData`) and the build fails unless the site adds `vite.ssr.noExternal`.
// The entry and everything it imports must therefore reach no bare module but
// `vue`, which loads the same in Node and the browser.
describe('flowreel/vitepress import graph', () => {
  it('imports nothing but vue and its own modules', () => {
    const bare = new Set<string>()
    const seen = new Set<string>()
    const visit = (file: string): void => {
      if (seen.has(file)) return
      seen.add(file)
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(/^\s*(import|export)\s+(type\s)?[^'";]*?from\s+['"]([^'"]+)['"]/gm)) {
        if (m[2]) continue // type-only: erased by tsc
        const spec = m[3] ?? ''
        if (spec.startsWith('.')) visit(path.resolve(path.dirname(file), spec.replace(/\.js$/, '.ts')))
        else bare.add(spec)
      }
      for (const m of text.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)) bare.add(m[1] ?? '')
    }
    visit(path.resolve('src/vitepress/index.ts'))
    expect(seen.size).toBeGreaterThan(3)
    expect([...bare].sort()).toEqual(['vue'])
  })
})
