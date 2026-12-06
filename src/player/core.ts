// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Framework-free player logic: which variant to show, fetching and checking
// a flow, the slide list, overlay geometry and the player's own strings. The
// Vue player (and later a custom element) only renders what this computes.
// Browser-safe: no Node imports, no zod.

import { asFlowIndex, asManifest } from '../manifest/guard.js'
import type { FlowEntry, Form, IndexVariant, Manifest, Theme } from '../manifest/schema.js'
import { flowIndexUrl, frameUrl, manifestUrl } from '../manifest/urls.js'

export interface VariantWish {
  locale: string
  theme: Theme
  form: Form
  /** Locale to fall back to when the wished one has no frames (default: the index's first locale). */
  fallbackLocale?: string
}

const flip = <T extends string>(value: T, a: T, b: T): T => (value === a ? b : a)

/**
 * The variant to show. One axis at a time, as markoto's player did: the exact
 * variant; the other theme; the other form factor; both flipped; then the same
 * order in the fallback locale. A variant without declared theme/form matches
 * any. Null when the flow has no variant in either locale.
 */
export function resolveVariant(index: { variants: readonly IndexVariant[] }, wish: VariantWish): IndexVariant | null {
  const otherTheme = flip(wish.theme, 'light', 'dark')
  const otherForm = flip(wish.form, 'desktop', 'mobile')
  const order: [Theme, Form][] = [
    [wish.theme, wish.form],
    [otherTheme, wish.form],
    [wish.theme, otherForm],
    [otherTheme, otherForm]
  ]
  const locales = [wish.locale, wish.fallbackLocale ?? index.variants[0]?.locale].filter(
    (l, i, all): l is string => typeof l === 'string' && all.indexOf(l) === i
  )
  for (const locale of locales) {
    const candidates = index.variants.filter(v => v.locale === locale)
    for (const [theme, form] of order) {
      const hit = candidates.find(v => (v.theme ?? theme) === theme && (v.form ?? form) === form)
      if (hit) return hit
    }
  }
  return null
}

/** Form factor for a rendered width: below the breakpoint the mobile frames read better. */
export function formForWidth(width: number, breakpoint = 640): Form {
  return width > 0 && width < breakpoint ? 'mobile' : 'desktop'
}

export type LoadResult =
  | { status: 'ok'; manifest: Manifest; variant: IndexVariant; frameUrl: (file: string) => string }
  | { status: 'missing' }
  | { status: 'invalid' }

export type FetchJson = (url: string) => Promise<unknown>

/** `fetch` that resolves to null on any HTTP error or network failure. */
export const defaultFetchJson: FetchJson = async url => {
  try {
    const response = await fetch(url, { credentials: 'same-origin' })
    return response.ok ? ((await response.json()) as unknown) : null
  } catch {
    return null
  }
}

/** Fetch `index.json`, pick the variant, fetch and check its manifest: two requests, no 404 probing. */
export async function loadFlow(
  base: string,
  slug: string,
  wish: VariantWish,
  fetchJson: FetchJson = defaultFetchJson
): Promise<LoadResult> {
  const rawIndex = await fetchJson(flowIndexUrl(base, slug))
  if (rawIndex === null) return { status: 'missing' }
  const index = asFlowIndex(rawIndex)
  if (!index) return { status: 'invalid' }
  const variant = resolveVariant(index, wish)
  if (!variant) return { status: 'missing' }
  const rawManifest = await fetchJson(manifestUrl(base, slug, variant.locale, variant.variant))
  if (rawManifest === null) return { status: 'missing' }
  const manifest = asManifest(rawManifest)
  if (!manifest) return { status: 'invalid' }
  return {
    status: 'ok',
    manifest,
    variant,
    frameUrl: file => frameUrl(base, slug, variant.locale, variant.variant, file)
  }
}

export type Slide = FlowEntry

/** The slides in order. Every entry is one slide (chapter cards included). */
export function slidesOf(manifest: Manifest): Slide[] {
  return manifest.entries
}

/** Text a slide shows (and the list mode uses as image description). */
export function slideText(slide: Slide): string {
  return slide.kind === 'chapter' || slide.kind === 'narration' ? slide.text : slide.caption
}

/** A box in percent of the frame, so overlays scale with the rendered image. */
export interface PercentBox {
  left: number
  top: number
  width: number
  height: number
}

export function percentBox(
  box: { x: number; y: number; w: number; h: number },
  viewport: { w: number; h: number }
): PercentBox {
  const pct = (v: number, of: number): number => Math.round((v / of) * 10000) / 100
  return {
    left: pct(box.x, viewport.w),
    top: pct(box.y, viewport.h),
    width: pct(box.w, viewport.w),
    height: pct(box.h, viewport.h)
  }
}

export function percentPoint(
  point: { x: number; y: number },
  viewport: { w: number; h: number }
): { left: number; top: number } {
  const { left, top } = percentBox({ ...point, w: 0, h: 0 }, viewport)
  return { left, top }
}

export interface PlayerStrings {
  previous: string
  next: string
  play: string
  pause: string
  /** `{n}` and `{total}` are replaced. */
  slideOf: string
  showList: string
  showSlides: string
  tryNext: string
  loading: string
  unavailable: string
  /** Accessible role description of one slide. */
  slide: string
  /** Accessible role description of the player. */
  player: string
}

export const PLAYER_STRINGS: Readonly<Record<'en' | 'de' | 'fr' | 'it', PlayerStrings>> = {
  en: {
    previous: 'Previous step',
    next: 'Next step',
    play: 'Play',
    pause: 'Pause',
    slideOf: 'Step {n} of {total}',
    showList: 'Show all steps as a list',
    showSlides: 'Show as slideshow',
    tryNext: 'Try next',
    loading: 'Loading the walkthrough…',
    unavailable: 'This walkthrough is not available yet.',
    slide: 'step',
    player: 'walkthrough'
  },
  de: {
    previous: 'Vorheriger Schritt',
    next: 'Nächster Schritt',
    play: 'Abspielen',
    pause: 'Anhalten',
    slideOf: 'Schritt {n} von {total}',
    showList: 'Alle Schritte als Liste zeigen',
    showSlides: 'Als Diashow zeigen',
    tryNext: 'Als Nächstes',
    loading: 'Die Anleitung wird geladen …',
    unavailable: 'Diese Anleitung ist noch nicht verfügbar.',
    slide: 'Schritt',
    player: 'Anleitung'
  },
  fr: {
    previous: 'Étape précédente',
    next: 'Étape suivante',
    play: 'Lecture',
    pause: 'Pause',
    slideOf: 'Étape {n} sur {total}',
    showList: 'Afficher toutes les étapes en liste',
    showSlides: 'Afficher en diaporama',
    tryNext: 'À essayer ensuite',
    loading: 'Chargement du guide…',
    unavailable: 'Ce guide n’est pas encore disponible.',
    slide: 'étape',
    player: 'guide'
  },
  it: {
    previous: 'Passo precedente',
    next: 'Passo successivo',
    play: 'Riproduci',
    pause: 'Pausa',
    slideOf: 'Passo {n} di {total}',
    showList: 'Mostra tutti i passi come elenco',
    showSlides: 'Mostra come presentazione',
    tryNext: 'Prova anche',
    loading: 'Caricamento della guida…',
    unavailable: 'Questa guida non è ancora disponibile.',
    slide: 'passo',
    player: 'guida'
  }
}

/** Built-in strings for `locale` (by language, English otherwise), overridden key by key. */
export function playerStrings(locale: string, overrides: Partial<PlayerStrings> = {}): PlayerStrings {
  const lang = locale.toLowerCase().split(/[-_]/)[0] ?? 'en'
  const base = lang in PLAYER_STRINGS ? PLAYER_STRINGS[lang as keyof typeof PLAYER_STRINGS] : PLAYER_STRINGS.en
  return { ...base, ...overrides }
}

export function slideOfText(strings: PlayerStrings, n: number, total: number): string {
  return strings.slideOf.replace('{n}', String(n)).replace('{total}', String(total))
}
