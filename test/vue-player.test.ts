// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
// @vitest-environment happy-dom
import { createApp, h, nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve()
    await nextTick()
  }
}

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

  it("an explicit title prop names the player, also once the manifest's title is loaded", async () => {
    const el = await mount({ title: 'Ein Dokument teilen' })
    expect(q(el, '.flowreel-controls')).not.toBeNull()
    expect(q(el, '.flowreel-player').getAttribute('aria-label')).toBe('Ein Dokument teilen')
  })

  it('French captions put a narrow no-break space before the colon', async () => {
    const el = await mount({ locale: 'fr-CH' })
    expect(q(el, '.flowreel-caption .flowreel-sr').textContent).toBe('Étape 1 sur 4\u202F: ')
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

  it("shows each frame's recorded host, the host prop only for frames without one", async () => {
    const manifest = sampleManifest()
    const [, approach, outcome] = manifest.entries
    if (approach?.kind !== 'approach' || outcome?.kind !== 'outcome') throw new Error('sample changed')
    approach.host = 'console.example.ch'
    approach.path = '/w/<id>'
    outcome.host = 'www.partner.example'
    const el = await mount(
      { host: 'fallback.example' },
      { ...files, '/flows/share/de/light-desktop/manifest.json': manifest }
    )
    await key(el, 'ArrowRight')
    expect(q(el, '.flowreel-address').textContent).toBe('console.example.ch/w/<id>')
    await key(el, 'ArrowRight')
    expect(q(el, '.flowreel-address').textContent).toBe('www.partner.example/d/1')
    await key(el, 'ArrowRight')
    expect(q(el, '.flowreel-address').textContent).toBe('fallback.example/d/1')
  })

  it("passes the reader's locale to the link resolver", async () => {
    const calls: unknown[][] = []
    const el = await mount({
      locale: 'fr-CH',
      fallbackLocale: 'de',
      linkResolver: (...args: unknown[]) => {
        calls.push(args)
        return '/fr/comment'
      }
    })
    await key(el, 'End')
    expect(q(el, '.flowreel-next').getAttribute('href')).toBe('/fr/comment')
    expect(calls.at(-1)).toEqual(['comment', 'fr-CH'])
  })

  describe('form factor', () => {
    const both = {
      ...files,
      '/flows/share/index.json': {
        ...index,
        variants: [...index.variants, { locale: 'de', variant: 'light-mobile', theme: 'light', form: 'mobile' }]
      },
      '/flows/share/de/light-mobile/manifest.json': { ...sampleManifest(), variant: 'light-mobile', form: 'mobile' }
    }
    const recording = (data: Record<string, unknown>) => {
      const urls: string[] = []
      return {
        urls,
        fetchJson: (url: string) => {
          urls.push(url)
          return Promise.resolve(data[url] ?? null)
        }
      }
    }
    const viewport = (wide: boolean) => {
      const queries: string[] = []
      vi.stubGlobal('matchMedia', (query: string) => {
        queries.push(query)
        return {
          matches: query.includes('min-width') ? wide : false,
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined
        }
      })
      return queries
    }

    it('follows the viewport, not the width of a narrow text column', async () => {
      // The player sits in a 500 px column on a wide screen: desktop frames.
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(500)
      viewport(true)
      const { urls, fetchJson } = recording(both)
      await mount({ form: undefined, fetchJson }, both)
      expect(urls.at(-1)).toBe('/flows/share/de/light-desktop/manifest.json')
    })

    it('picks mobile frames below the breakpoint, which is configurable', async () => {
      const queries = viewport(false)
      const { urls, fetchJson } = recording(both)
      await mount({ form: undefined, formBreakpoint: 960, fetchJson }, both)
      expect(queries).toContain('(min-width: 960px)')
      expect(urls.at(-1)).toBe('/flows/share/de/light-mobile/manifest.json')
    })

    it('an explicit form prop wins over the viewport', async () => {
      viewport(false)
      const { urls, fetchJson } = recording(both)
      await mount({ form: 'desktop', fetchJson }, both)
      expect(urls.at(-1)).toBe('/flows/share/de/light-desktop/manifest.json')
    })
  })

  describe('enlarged frame', () => {
    const open = async (el: HTMLElement): Promise<HTMLElement> => {
      await key(el, 'ArrowRight')
      const zoom = q(el, '.flowreel-zoom')
      zoom.focus()
      zoom.click()
      await settle()
      return zoom
    }

    it('a keyboard-reachable button over the frame opens a labelled modal dialog', async () => {
      const el = await mount({})
      expect(el.querySelector('dialog')).toBeNull()
      const zoom = await open(el)
      expect(zoom.tagName).toBe('BUTTON')
      expect(zoom.getAttribute('aria-label')).toBe('Schritt vergrößern: Auf Teilen klicken')
      expect(zoom.getAttribute('aria-haspopup')).toBe('dialog')
      const dialog = q(el, 'dialog.flowreel-dialog') as HTMLDialogElement
      expect(dialog.open).toBe(true)
      const title = q(el, `#${dialog.getAttribute('aria-labelledby') ?? 'none'}`)
      expect(title.textContent).toBe('Schritt 2 von 4: Auf Teilen klicken')
      const image = dialog.querySelector('img')
      expect(image?.getAttribute('alt')).toBe('Auf Teilen klicken')
      expect(image?.getAttribute('src')).toBe('/flows/share/de/light-desktop/01.webp')
      expect(document.activeElement?.textContent).toBe('Schließen')
    })

    it('Escape closes it and returns focus to the frame', async () => {
      const el = await mount({})
      const zoom = await open(el)
      q(el, 'dialog').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await settle()
      expect(el.querySelector('dialog')).toBeNull()
      expect(document.activeElement).toBe(zoom)
      // The slideshow did not move.
      expect(q(el, '.flowreel-caption').textContent).toContain('Schritt 2 von 4')
    })

    it('keeps focus inside and keys do not drive the slideshow behind it', async () => {
      const el = await mount({})
      await open(el)
      const dialog = q(el, 'dialog')
      const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      dialog.dispatchEvent(tab)
      expect(tab.defaultPrevented).toBe(true)
      expect(dialog.contains(document.activeElement)).toBe(true)
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      await settle()
      expect(q(el, '.flowreel-caption').textContent).toContain('Schritt 2 von 4')
    })

    it('the close button and a backdrop click close it', async () => {
      const el = await mount({})
      await open(el)
      ;(document.activeElement as HTMLElement).click()
      await settle()
      expect(el.querySelector('dialog')).toBeNull()
      await open(el)
      q(el, 'dialog').click()
      await settle()
      expect(el.querySelector('dialog')).toBeNull()
    })

    it('fits the frame within the viewport in both dimensions and locks the page scroll', async () => {
      // 1600×900: the width would allow the natural 1280 px, the height does not.
      vi.stubGlobal('innerWidth', 1600)
      vi.stubGlobal('innerHeight', 900)
      // happy-dom has no layout: give the dialog and the canvas the sizes a browser would.
      const sizes: Record<string, Record<string, number>> = {
        'flowreel-dialog': {
          offsetWidth: 1242,
          clientWidth: 1240,
          scrollWidth: 1240,
          offsetHeight: 862,
          clientHeight: 860,
          scrollHeight: 860
        },
        'flowreel-canvas': { offsetWidth: 1216, offsetHeight: 760 }
      }
      for (const prop of [
        'offsetWidth',
        'offsetHeight',
        'clientWidth',
        'clientHeight',
        'scrollWidth',
        'scrollHeight'
      ]) {
        vi.spyOn(HTMLElement.prototype, prop as 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
          const cls = [...this.classList].find(c => c in sizes)
          return (cls ? sizes[cls]?.[prop] : undefined) ?? 0
        })
      }
      document.documentElement.style.overflow = 'scroll'
      const el = await mount({})
      await open(el)
      // Chrome around the image: 26 px across, 102 px down (header, address bar, padding); 32 px viewport margin.
      // Scale min(1, (1600-32-26)/1280, (900-32-102)/800) = 0.9575 → 1225 × 766.
      const canvas = q(el, 'dialog .flowreel-canvas')
      expect(canvas.style.width).toBe('1225px')
      expect(document.documentElement.style.overflow).toBe('hidden')
      ;(document.activeElement as HTMLElement).click()
      await settle()
      expect(document.documentElement.style.overflow).toBe('scroll')
      document.documentElement.style.overflow = ''
    })

    it('list mode frames can be enlarged too', async () => {
      const el = await mount({})
      q(el, '.flowreel-mode').click()
      await nextTick()
      const zooms = el.querySelectorAll<HTMLElement>('.flowreel-list .flowreel-zoom')
      expect(zooms).toHaveLength(3)
      zooms[1]?.click()
      await settle()
      expect(q(el, 'dialog img').getAttribute('alt')).toBe('Der Link ist kopiert.')
    })
  })
})
