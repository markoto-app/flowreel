// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
// @vitest-environment happy-dom
import { createApp, h, nextTick } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import { FlowPlayer } from '../src/vue/FlowPlayer.js'
import { sampleManifest } from './samples.js'

const index = {
  version: 1,
  slug: 'share',
  title: 'Share a document',
  variants: [{ locale: 'de', variant: 'light-desktop', theme: 'light', form: 'desktop' }]
}
const files: Record<string, unknown> = {
  '/flows/share/index.json': index,
  '/flows/share/de/light-desktop/manifest.json': sampleManifest()
}

let unmount: (() => void) | null = null
afterEach(() => {
  unmount?.()
  unmount = null
  document.body.innerHTML = ''
})

async function mount(props: Record<string, unknown>, data = files): Promise<HTMLElement> {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const app = createApp({
    render: () =>
      h(FlowPlayer, {
        id: 'share',
        locale: 'de',
        theme: 'light',
        form: 'desktop',
        lazy: false,
        fetchJson: (url: string) => Promise.resolve(data[url] ?? null),
        ...props
      })
  })
  app.mount(el)
  unmount = () => {
    app.unmount()
  }
  for (let i = 0; i < 5; i++) {
    await Promise.resolve()
    await nextTick()
  }
  return el
}

const q = (el: HTMLElement, sel: string): HTMLElement => {
  const found = el.querySelector<HTMLElement>(sel)
  if (!found) throw new Error(`no ${sel}`)
  return found
}
const key = async (el: HTMLElement, k: string): Promise<void> => {
  q(el, '.flowreel-player').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
  await nextTick()
}

describe('FlowPlayer', () => {
  it('is a labelled, focusable region with a polite caption that names the step', async () => {
    const el = await mount({})
    const region = q(el, '.flowreel-player')
    expect(region.getAttribute('aria-label')).toBe('Share a document')
    expect(region.getAttribute('aria-roledescription')).toBe('Anleitung')
    expect(region.getAttribute('tabindex')).toBe('0')
    const caption = q(el, '.flowreel-caption')
    expect(caption.getAttribute('aria-live')).toBe('polite')
    expect(caption.textContent).toBe('Schritt 1 von 4: Teilen')
  })

  it('moves with the arrow keys, Home and End', async () => {
    const el = await mount({})
    await key(el, 'ArrowRight')
    expect(q(el, '.flowreel-caption').textContent).toBe('Schritt 2 von 4: Auf Teilen klicken')
    expect(q(el, '.flowreel-image').getAttribute('alt')).toBe('')
    expect(q(el, '.flowreel-image').getAttribute('src')).toBe('/flows/share/de/light-desktop/01.webp')
    expect(q(el, '.flowreel-cursor').style.left).toBe('50%')
    await key(el, 'End')
    expect(q(el, '.flowreel-caption').textContent).toBe('Schritt 4 von 4: ')
    await key(el, 'ArrowRight')
    expect(q(el, '.flowreel-caption').textContent).toContain('Schritt 4 von 4')
    await key(el, 'Home')
    expect(q(el, '.flowreel-caption').textContent).toContain('Schritt 1 von 4')
  })

  it('draws highlights in percent of the frame', async () => {
    const el = await mount({})
    await key(el, 'End')
    await key(el, 'ArrowLeft')
    const hl = q(el, '.flowreel-highlight')
    expect([hl.style.left, hl.style.top, hl.style.width, hl.style.height]).toEqual(['10%', '10%', '50%', '50%'])
    expect(hl.textContent).toBe('Link')
  })

  it('shows all steps as a list, images described by their captions', async () => {
    const el = await mount({})
    const toggle = q(el, '.flowreel-mode')
    expect(toggle.textContent).toBe('Alle Schritte als Liste zeigen')
    toggle.click()
    await nextTick()
    const items = el.querySelectorAll('.flowreel-list-item')
    expect(items).toHaveLength(4)
    expect([...el.querySelectorAll('.flowreel-list img')].map(i => i.getAttribute('alt'))).toEqual([
      'Auf Teilen klicken',
      'Der Link ist kopiert.',
      'Fertig.'
    ])
    expect(el.querySelector('.flowreel-highlight')).toBeNull()
  })

  it('offers no autoplay unless asked, and Space does nothing then', async () => {
    const el = await mount({})
    expect([...el.querySelectorAll('.flowreel-button')].map(b => b.textContent)).not.toContain('Abspielen')
    await key(el, ' ')
    expect(q(el, '.flowreel-caption').textContent).toContain('Schritt 1 von 4')
  })

  it('links "Try next" through the resolver on the last step only', async () => {
    const el = await mount({ linkResolver: (slug: string) => `/guide/${slug}` })
    expect(el.querySelector('.flowreel-next')).toBeNull()
    await key(el, 'End')
    expect(q(el, '.flowreel-next').getAttribute('href')).toBe('/guide/comment')
  })

  it('shows a placeholder with the title when frames are missing or the version is unknown', async () => {
    const missing = await mount({ title: 'Teilen' }, {})
    expect(q(missing, '.flowreel-placeholder').textContent).toBe('TeilenDiese Anleitung ist noch nicht verfügbar.')
    unmount?.()
    const v2 = await mount(
      {},
      { ...files, '/flows/share/de/light-desktop/manifest.json': { ...sampleManifest(), version: 2 } }
    )
    expect(v2.querySelector('.flowreel-placeholder')).not.toBeNull()
    expect(v2.querySelector('.flowreel-controls')).toBeNull()
  })
})
