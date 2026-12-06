// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { describe, expect, it } from 'vitest'
import {
  PLAYER_STRINGS,
  fitFrame,
  formForViewport,
  formForWidth,
  loadFlow,
  percentBox,
  captionedText,
  playerStrings,
  resolveLocale,
  resolveVariant,
  slideOfText
} from '../src/player/core.js'
import { sampleManifest } from './samples.js'

const index = {
  variants: [
    { locale: 'de', variant: 'light-desktop', theme: 'light', form: 'desktop' },
    { locale: 'de', variant: 'dark-mobile', theme: 'dark', form: 'mobile' },
    { locale: 'fr', variant: 'light-mobile', theme: 'light', form: 'mobile' }
  ]
} as const

describe('resolveVariant', () => {
  it('takes the exact variant', () => {
    expect(resolveVariant(index, { locale: 'de', theme: 'dark', form: 'mobile' })?.variant).toBe('dark-mobile')
  })

  it('flips the theme before the form factor', () => {
    // de dark-desktop is missing: light-desktop (other theme) beats dark-mobile (other form)
    expect(resolveVariant(index, { locale: 'de', theme: 'dark', form: 'desktop' })?.variant).toBe('light-desktop')
  })

  it('then the form factor, then both', () => {
    expect(resolveVariant(index, { locale: 'fr', theme: 'light', form: 'desktop' })?.variant).toBe('light-mobile')
    expect(resolveVariant(index, { locale: 'fr', theme: 'dark', form: 'desktop' })?.variant).toBe('light-mobile')
  })

  it('falls back to the fallback locale (default: the first one listed)', () => {
    expect(resolveVariant(index, { locale: 'it', theme: 'light', form: 'desktop' })).toMatchObject({
      locale: 'de',
      variant: 'light-desktop'
    })
    expect(resolveVariant(index, { locale: 'it', theme: 'light', form: 'mobile', fallbackLocale: 'fr' })).toMatchObject(
      { locale: 'fr' }
    )
  })

  it("serves a page's regional locale from frames published per language", () => {
    // `de-CH` has no frames of its own: `de` serves it, not the fallback `fr`.
    expect(
      resolveVariant(index, { locale: 'de-CH', theme: 'light', form: 'desktop', fallbackLocale: 'fr' })
    ).toMatchObject({ locale: 'de', variant: 'light-desktop' })
    expect(resolveVariant(index, { locale: 'FR-ch', theme: 'light', form: 'mobile' })?.locale).toBe('fr')
  })

  it('is null for an empty flow', () => {
    expect(resolveVariant({ variants: [] }, { locale: 'de', theme: 'light', form: 'desktop' })).toBeNull()
  })

  it('a variant without declared axes matches any wish', () => {
    expect(
      resolveVariant(
        { variants: [{ locale: 'en', variant: 'default' }] },
        { locale: 'en', theme: 'dark', form: 'mobile' }
      )?.variant
    ).toBe('default')
  })
})

describe('resolveLocale', () => {
  it('matches exactly, then the primary language subtag, then a sibling region', () => {
    expect(resolveLocale(['de', 'de-CH', 'fr'], 'de-CH')).toBe('de-CH')
    expect(resolveLocale(['fr', 'de'], 'de-CH')).toBe('de')
    expect(resolveLocale(['de-AT', 'fr'], 'de-CH')).toBe('de-AT')
    expect(resolveLocale(['de-CH'], 'de')).toBe('de-CH')
    expect(resolveLocale(['en-GB'], 'en_US')).toBe('en-GB')
    expect(resolveLocale(['fr', 'it'], 'de-CH')).toBeNull()
  })
})

describe('formForViewport', () => {
  it('desktop from the breakpoint up, by media query; null without matchMedia (server render)', () => {
    const queries: string[] = []
    const mm = (wide: boolean) => (q: string) => {
      queries.push(q)
      return { matches: wide }
    }
    expect(formForViewport(640, mm(true))).toBe('desktop')
    expect(formForViewport(960, mm(false))).toBe('mobile')
    expect(queries).toEqual(['(min-width: 640px)', '(min-width: 960px)'])
    expect(formForViewport(640, undefined)).toBeNull()
  })
})

describe('loadFlow', () => {
  const urls: string[] = []
  const fetchFrom = (files: Record<string, unknown>) => (url: string) => {
    urls.push(url)
    return Promise.resolve(files[url] ?? null)
  }
  const goodIndex = {
    version: 1,
    slug: 'share',
    title: 'Share',
    variants: [{ locale: 'de', variant: 'light-desktop', theme: 'light', form: 'desktop' }]
  }

  it('makes two requests: index, then the chosen manifest', async () => {
    urls.length = 0
    const result = await loadFlow(
      '/flows/',
      'share',
      { locale: 'de', theme: 'light', form: 'desktop' },
      fetchFrom({
        '/flows/share/index.json': goodIndex,
        '/flows/share/de/light-desktop/manifest.json': sampleManifest()
      })
    )
    expect(urls).toEqual(['/flows/share/index.json', '/flows/share/de/light-desktop/manifest.json'])
    expect(result.status).toBe('ok')
    if (result.status === 'ok') expect(result.frameUrl('01.webp')).toBe('/flows/share/de/light-desktop/01.webp')
  })

  it('missing index or manifest is "missing", an unknown version "invalid"', async () => {
    const wish = { locale: 'de', theme: 'light', form: 'desktop' } as const
    expect((await loadFlow('/f', 'share', wish, fetchFrom({}))).status).toBe('missing')
    expect((await loadFlow('/f', 'share', wish, fetchFrom({ '/f/share/index.json': goodIndex }))).status).toBe(
      'missing'
    )
    const v2 = { ...sampleManifest(), version: 2 }
    expect(
      (
        await loadFlow(
          '/f',
          'share',
          wish,
          fetchFrom({ '/f/share/index.json': goodIndex, '/f/share/de/light-desktop/manifest.json': v2 })
        )
      ).status
    ).toBe('invalid')
  })
})

describe('geometry and strings', () => {
  it('converts boxes to percent of the viewport', () => {
    expect(percentBox({ x: 128, y: 80, w: 640, h: 400 }, { w: 1280, h: 800 })).toEqual({
      left: 10,
      top: 10,
      width: 50,
      height: 50
    })
  })

  it('picks the form factor by width', () => {
    expect(formForWidth(390)).toBe('mobile')
    expect(formForWidth(800)).toBe('desktop')
    expect(formForWidth(0)).toBe('desktop')
  })

  it('has built-in strings by language and lets the host override them', () => {
    expect(playerStrings('de-CH').next).toBe('Nächster Schritt')
    expect(playerStrings('rm').next).toBe('Next step')
    expect(playerStrings('fr', { next: 'Suite' }).next).toBe('Suite')
    expect(slideOfText(playerStrings('it'), 2, 5)).toBe('Passo 2 di 5')
  })

  it('resolves the exact locale, then the language: de-CH and de-LI write ss, not ß', () => {
    expect(playerStrings('de-CH').close).toBe('Schliessen')
    expect(playerStrings('de-ch').enlarge).toBe('Schritt vergrössern')
    expect(playerStrings('de-LI').close).toBe('Schliessen')
    expect(playerStrings('de-AT').close).toBe('Schließen')
    expect(playerStrings('de').close).toBe('Schließen')
    for (const [locale, strings] of Object.entries(PLAYER_STRINGS)) {
      if (locale === 'de-CH' || locale === 'de-LI') expect(Object.values(strings).join(' '), locale).not.toContain('ß')
    }
  })

  it('joins a label and a text with the typography of each language', () => {
    // French: a narrow no-break space (U+202F) before the colon.
    expect(captionedText(playerStrings('fr'), slideOfText(playerStrings('fr'), 1, 15), 'Ouvrir')).toBe(
      'Étape 1 sur 15\u202F: Ouvrir'
    )
    expect(captionedText(playerStrings('fr-CH'), 'Étape 1 sur 15', 'Ouvrir')).toBe('Étape 1 sur 15\u202F: Ouvrir')
    expect(captionedText(playerStrings('de'), 'Schritt 1 von 15', 'Öffnen')).toBe('Schritt 1 von 15: Öffnen')
    expect(captionedText(playerStrings('en'), 'Step 1 of 15', 'Open')).toBe('Step 1 of 15: Open')
    expect(captionedText(playerStrings('it'), 'Passo 1 di 15', 'Apri')).toBe('Passo 1 di 15: Apri')
  })

  it('built-in strings keep their typography: no straight apostrophes, no space-separated ellipsis that can wrap', () => {
    for (const [locale, strings] of Object.entries(PLAYER_STRINGS)) {
      for (const [key, text] of Object.entries(strings)) {
        expect(text, `${locale}.${key}`).not.toMatch(/'/)
        expect(text, `${locale}.${key}`).not.toMatch(/ …|\.\.\./)
        expect(text, `${locale}.${key}`).not.toMatch(/ [:;!?]/)
      }
    }
  })
})

describe('fitFrame', () => {
  it('fits within the viewport in both dimensions, keeping the aspect ratio', () => {
    // 1280×900 screen, 1280×800 frame, 140 px of header, address bar and padding: the height decides.
    expect(fitFrame({ w: 1280, h: 800 }, { width: 1280, height: 900 }, { x: 26, y: 140 })).toEqual({
      width: 1164,
      height: 728
    })
    // A narrow screen: the width decides.
    expect(fitFrame({ w: 1280, h: 800 }, { width: 600, height: 900 })).toEqual({ width: 568, height: 355 })
  })

  it('never upscales beyond the natural size', () => {
    expect(fitFrame({ w: 390, h: 720 }, { width: 2560, height: 1440 }, { x: 20, y: 100 })).toEqual({
      width: 390,
      height: 720
    })
  })
})
