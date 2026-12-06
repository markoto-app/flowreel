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
  /** The reader's locale, e.g. a page's `de-CH`; matched as `resolveLocale` describes. */
  locale: string
  theme: Theme
  form: Form
  /** Locale to fall back to when the wished one has no frames (default: the index's first locale). */
  fallbackLocale?: string
}

const flip = <T extends string>(value: T, a: T, b: T): T => (value === a ? b : a)

const primary = (locale: string): string => locale.toLowerCase().split(/[-_]/)[0] ?? ''

/**
 * The published locale that serves `wanted`: an exact match (case-insensitive),
 * else the locale that is `wanted`'s primary language subtag (`de-CH` → `de`),
 * else one with the same primary subtag (`de-CH` → `de-AT`, `de` → `de-CH`;
 * the first in `available` order). Null when none shares the language.
 */
export function resolveLocale(available: readonly string[], wanted: string): string | null {
  const lower = wanted.toLowerCase()
  const exact = available.find(l => l.toLowerCase() === lower)
  if (exact) return exact
  const lang = primary(wanted)
  if (!lang) return null
  return available.find(l => l.toLowerCase() === lang) ?? available.find(l => primary(l) === lang) ?? null
}

/**
 * The variant to show. One axis at a time, as markoto's player did: the exact
 * variant; the other theme; the other form factor; both flipped; then the same
 * order in the fallback locale. The locales are matched by `resolveLocale`
 * (exact, then the primary language subtag), so a `de-CH` page finds frames
 * published as `de`. A variant without declared theme/form matches any. Null
 * when the flow has no variant in either locale.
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
  const available = [...new Set(index.variants.map(v => v.locale))]
  const fallback = wish.fallbackLocale === undefined ? available[0] : resolveLocale(available, wish.fallbackLocale)
  const locales = [resolveLocale(available, wish.locale), fallback].filter(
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

/** Form factor for a width in CSS pixels: below the breakpoint the mobile frames read better. */
export function formForWidth(width: number, breakpoint = DEFAULT_FORM_BREAKPOINT): Form {
  return width > 0 && width < breakpoint ? 'mobile' : 'desktop'
}

/** Viewport width (CSS px) below which players pick mobile frames by default. */
export const DEFAULT_FORM_BREAKPOINT = 640

/** The media query that selects desktop frames for a breakpoint. */
export const formMediaQuery = (breakpoint = DEFAULT_FORM_BREAKPOINT): string => `(min-width: ${breakpoint}px)`

/**
 * Form factor for the reader's viewport (not the player's width: a docs text
 * column is narrow on every screen): desktop from the breakpoint up. Null
 * where there is no `matchMedia` (a server render), so callers decide later.
 */
export function formForViewport(
  breakpoint = DEFAULT_FORM_BREAKPOINT,
  mm: ((query: string) => { matches: boolean }) | undefined = typeof matchMedia === 'function' ? matchMedia : undefined
): Form | null {
  if (!mm) return null
  return mm(formMediaQuery(breakpoint)).matches ? 'desktop' : 'mobile'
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

/** Space (CSS px) an enlarged frame's dialog keeps free around itself, in total per axis. */
export const DIALOG_MARGIN = 32

/**
 * The size of an enlarged frame: its natural size (`viewport`, CSS px), scaled
 * down to fit the reader's viewport in both dimensions after `chrome` (what the
 * dialog adds around the image: header, address bar, padding, borders) and the
 * dialog's margin, keeping the aspect ratio, never scaled up.
 */
export function fitFrame(
  natural: { w: number; h: number },
  viewport: { width: number; height: number },
  chrome: { x: number; y: number } = { x: 0, y: 0 },
  margin = DIALOG_MARGIN
): { width: number; height: number } {
  const scale = Math.max(
    0,
    Math.min(1, (viewport.width - margin - chrome.x) / natural.w, (viewport.height - margin - chrome.y) / natural.h)
  )
  return { width: Math.floor(natural.w * scale), height: Math.floor(natural.h * scale) }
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
  /** Label of the button over a frame that opens it at full size. */
  enlarge: string
  /** Label of the button that closes the enlarged frame. */
  close: string
  /**
   * A label followed by a text, as in "Step 2 of 5: Click Save" (the caption's
   * screen-reader prefix, the enlarged frame's title, the enlarge button);
   * `{label}` and `{text}` are replaced. French puts a narrow no-break space
   * before the colon.
   */
  captioned: string
}

const DE: PlayerStrings = {
  previous: 'Vorheriger Schritt',
  next: 'Nächster Schritt',
  play: 'Abspielen',
  pause: 'Anhalten',
  slideOf: 'Schritt {n} von {total}',
  showList: 'Alle Schritte als Liste zeigen',
  showSlides: 'Als Diashow zeigen',
  tryNext: 'Als Nächstes',
  // A no-break space keeps the ellipsis on the word's line.
  loading: 'Die Anleitung wird geladen\u00A0…',
  unavailable: 'Diese Anleitung ist noch nicht verfügbar.',
  slide: 'Schritt',
  player: 'Anleitung',
  enlarge: 'Schritt vergrößern',
  close: 'Schließen',
  captioned: '{label}: {text}'
}

/** Swiss (and Liechtenstein) German: "ss" for "ß". */
const DE_CH: PlayerStrings = {
  ...DE,
  enlarge: 'Schritt vergrössern',
  close: 'Schliessen'
}

/**
 * Built-in strings by locale. `playerStrings` resolves the exact locale first,
 * then its language (`de-AT` → `de`), then English.
 */
export const PLAYER_STRINGS: Readonly<Record<'en' | 'de' | 'de-CH' | 'de-LI' | 'fr' | 'it', PlayerStrings>> = {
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
    player: 'walkthrough',
    enlarge: 'Enlarge step',
    close: 'Close',
    captioned: '{label}: {text}'
  },
  de: DE,
  'de-CH': DE_CH,
  'de-LI': DE_CH,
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
    player: 'guide',
    enlarge: 'Agrandir l’étape',
    close: 'Fermer',
    // U+202F NARROW NO-BREAK SPACE before the colon.
    captioned: '{label}\u202F: {text}'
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
    player: 'guida',
    enlarge: 'Ingrandisci il passo',
    close: 'Chiudi',
    captioned: '{label}: {text}'
  }
}

/**
 * Built-in strings for `locale`, overridden key by key: the exact locale
 * (`de-CH`), else its language (`de-AT` → `de`), as `resolveLocale` matches;
 * English otherwise.
 */
export function playerStrings(locale: string, overrides: Partial<PlayerStrings> = {}): PlayerStrings {
  const builtIn = PLAYER_STRINGS as Readonly<Record<string, PlayerStrings>>
  const key = resolveLocale(Object.keys(builtIn), locale)
  return { ...((key ? builtIn[key] : undefined) ?? PLAYER_STRINGS.en), ...overrides }
}

/** `strings.captioned` with its label and text: "Step 2 of 5: Click Save". */
export function captionedText(strings: PlayerStrings, label: string, text: string): string {
  return strings.captioned.replace('{label}', label).replace('{text}', text)
}

export function slideOfText(strings: PlayerStrings, n: number, total: number): string {
  return strings.slideOf.replace('{n}', String(n)).replace('{total}', String(total))
}
