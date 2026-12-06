// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { describe, expect, it } from 'vitest'
import { formForWidth, loadFlow, percentBox, playerStrings, resolveVariant, slideOfText } from '../src/player/core.js'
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
})
