// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { describe, expect, expectTypeOf, it } from 'vitest'
import { defineSignal, flowProjects } from '../src/playwright/index.js'

const variants = [{ theme: 'light', form: 'desktop' }] as const
const signal = (name: string) => defineSignal({ name, install: () => undefined })

describe('flowProjects', () => {
  it('gives each locale its browser locale (default: the locale itself)', () => {
    const projects = flowProjects({ locales: ['de', 'fr'], variants })
    expect(projects.map(p => [p.name, p.use?.locale])).toEqual([
      ['de-light-desktop', 'de'],
      ['fr-light-desktop', 'fr']
    ])
  })

  it('maps suite locales to browser locales', () => {
    const byMap = flowProjects({ locales: ['de', 'en'], variants, browserLocale: { de: 'de-CH' } })
    expect(byMap.map(p => p.use?.locale)).toEqual(['de-CH', 'en'])
    const byFunction = flowProjects({ locales: ['fr'], variants, browserLocale: l => `${l}-CH` })
    expect(byFunction[0]?.use?.locale).toBe('fr-CH')
  })

  it('applies per-locale use over the shared one, appending signals', () => {
    const shared = signal('shared')
    const projects = flowProjects({
      locales: ['de', 'fr'],
      variants,
      reducedMotion: 'reduce',
      use: { timezoneId: 'UTC', flowOptions: { settleMs: 300, signals: [shared] } },
      perLocale: locale => ({
        ...(locale === 'de' ? { timezoneId: 'Europe/Zurich' } : {}),
        flowOptions: { signals: [signal(`strings-${locale}`)], quiet: locale === 'fr' }
      })
    })
    const [de, fr] = projects
    expect(de?.use?.timezoneId).toBe('Europe/Zurich')
    expect(fr?.use?.timezoneId).toBe('UTC')
    expect(de?.use?.reducedMotion).toBe('reduce')
    expect(de?.use?.flowOptions?.signals?.map(s => s.name)).toEqual(['shared', 'strings-de'])
    expect(fr?.use?.flowOptions).toMatchObject({ settleMs: 300, quiet: true, locale: 'fr', variant: 'light-desktop' })
  })

  it('an explicit use.locale wins over the default browser locale', () => {
    expect(flowProjects({ locales: ['de'], variants, use: { locale: 'de-AT' } })[0]?.use?.locale).toBe('de-AT')
  })

  // Type-level (checked by `npm run typecheck`): a readonly tuple of locales,
  // callbacks typed with its literal locales.
  it('accepts a readonly locales tuple and hands callbacks the literal locale type', () => {
    const LOCALES = ['de', 'fr'] as const
    const seen: string[] = []
    const projects = flowProjects({
      locales: LOCALES,
      variants,
      browserLocale: locale => {
        expectTypeOf(locale).toEqualTypeOf<'de' | 'fr'>()
        return `${locale}-CH`
      },
      perLocale: locale => {
        expectTypeOf(locale).toEqualTypeOf<'de' | 'fr'>()
        seen.push(locale)
        return {}
      }
    })
    expect(projects.map(p => p.use?.locale)).toEqual(['de-CH', 'fr-CH'])
    expect(seen).toEqual(['de', 'fr'])
    const byMap = flowProjects({ locales: LOCALES, variants, browserLocale: { de: 'de-CH' } })
    expect(byMap.map(p => p.use?.locale)).toEqual(['de-CH', 'fr'])
    // @ts-expect-error: a browser locale for a locale the suite does not record
    flowProjects({ locales: LOCALES, variants, browserLocale: { it: 'it-CH' } })
  })
})
