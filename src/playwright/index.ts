// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Public entry of the recorder: `withFlow(baseTest, defaults)` extends any
// existing `test` with the `flow` fixture; `test` is the same on top of
// Playwright's own `test`, for `mergeTests(appTest, test)`.

import {
  test as playwrightTest,
  type PlaywrightTestArgs,
  type PlaywrightTestOptions,
  type PlaywrightWorkerArgs,
  type PlaywrightWorkerOptions,
  type Project,
  type TestType
} from '@playwright/test'
import type { Form, Theme } from '../manifest/schema.js'
import { ensureRunId } from './identity.js'
import { recordFlow } from './recorder.js'
import type { Flow, FlowOptions } from './types.js'

ensureRunId()

/** The fixtures a flow test gets. */
export interface FlowFixtures {
  flow: Flow
  /** Per-project recorder options; set them in `use: { flowOptions: {...} }`. */
  flowOptions: FlowOptions
}

/** Type argument for `defineConfig<FlowProjectOptions>(...)` so `use.flowOptions` is typed. */
export interface FlowProjectOptions {
  flowOptions: FlowOptions
}

type BaseArgs = PlaywrightTestArgs & PlaywrightTestOptions
/** A Playwright project whose `use` takes `flowOptions`. */
export type FlowProject = Project<PlaywrightTestOptions & FlowProjectOptions, PlaywrightWorkerOptions>
type BaseWorker = PlaywrightWorkerArgs & PlaywrightWorkerOptions

/**
 * Extend `baseTest` with the `flow` fixture. `defaults` apply to every project;
 * a project's `use.flowOptions` overrides them key by key.
 */
export function withFlow<T extends BaseArgs, W extends BaseWorker>(
  baseTest: TestType<T, W>,
  defaults: FlowOptions = {}
): TestType<T & FlowFixtures, W> {
  const base = baseTest as unknown as TestType<BaseArgs, BaseWorker>
  const extended = base.extend<FlowFixtures>({
    flowOptions: [{}, { option: true }],
    flow: async (
      { page, browser, baseURL, isMobile, hasTouch, colorScheme, locale, deviceScaleFactor, flowOptions },
      use,
      testInfo
    ) => {
      await recordFlow(
        { page, browser, baseURL, isMobile, hasTouch, colorScheme, locale, deviceScaleFactor },
        { ...defaults, ...flowOptions },
        use,
        testInfo
      )
    }
  })
  return extended as unknown as TestType<T & FlowFixtures, W>
}

/** Playwright's `test` with the `flow` fixture. */
export const test = withFlow(playwrightTest)
export const expect = test.expect

/** Documented default viewports (markoto's): desktop 1280×800, mobile 390×720, both at 1x. */
export const DEFAULT_VIEWPORTS: Readonly<Record<Form, { width: number; height: number }>> = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 720 }
}

export interface ProjectVariant {
  /** Directory name (default `<theme>-<form>`). */
  name?: string
  theme: Theme
  form: Form
}

/** markoto's four variants: light and dark, desktop and mobile. */
export const DEFAULT_VARIANTS: readonly ProjectVariant[] = [
  { theme: 'light', form: 'desktop' },
  { theme: 'dark', form: 'desktop' },
  { theme: 'light', form: 'mobile' },
  { theme: 'dark', form: 'mobile' }
]

/** Extra `use` of the generated projects; its `flowOptions` are merged under each project's own. */
export type FlowProjectUse = Partial<PlaywrightTestOptions> & Partial<FlowProjectOptions>

/** Options of `flowProjects`, generic over the suite's locales (`L`, inferred from `locales`). */
export interface FlowProjectsOptions<L extends string = string> {
  /** The suite's locales; a readonly tuple (`['de', 'fr'] as const`) types the callbacks with its literals. */
  locales: readonly L[]
  /** Default: the four of DEFAULT_VARIANTS. */
  variants?: readonly ProjectVariant[]
  /** Override the viewport per form factor. */
  viewports?: Partial<Record<Form, { width: number; height: number }>>
  /** Device scale factor (default 1). */
  deviceScaleFactor?: number
  /**
   * The browser locale (`use.locale`, what `navigator.language` and
   * `Accept-Language` say) of each suite locale: a map or a function. Default:
   * the suite locale itself (`de` records with a `de` browser).
   */
  browserLocale?: Readonly<Partial<Record<L, string>>> | ((locale: L) => string)
  /** `prefers-reduced-motion` of every project (`use.reducedMotion`); Playwright's default when unset. */
  reducedMotion?: 'reduce' | 'no-preference'
  /** Extra `use` for every project; its `flowOptions` are merged under each project's own. */
  use?: FlowProjectUse
  /**
   * Extra `use` for one locale's projects (timezone, signals that read the
   * locale's strings), applied over `use`. Its `flowOptions` are merged key by
   * key over the shared ones, except `signals`, which are appended.
   */
  perLocale?: (locale: L) => FlowProjectUse
  /** Extra project settings (testDir, testMatch, ...) for every project. */
  project?: Omit<FlowProject, 'name' | 'use'>
}

const browserLocaleOf = <L extends string>(options: FlowProjectsOptions<L>, locale: L): string => {
  const map = options.browserLocale
  if (!map) return locale
  return typeof map === 'function' ? map(locale) : (map[locale] ?? locale)
}

/**
 * One Playwright project per locale × variant, named `<locale>-<variant>`,
 * with the browser locale, viewport, touch and colour scheme of the variant.
 * Mobile projects get `isMobile` and `hasTouch` (Chromium only; Firefox does
 * not support `isMobile`). Precedence, lowest first: `browserLocale` and
 * `reducedMotion`, `use`, `perLocale(locale)`, then what the variant sets
 * (viewport, scale, touch, colour scheme, the variant's `flowOptions` identity).
 */
export function flowProjects<const L extends string>(options: FlowProjectsOptions<L>): FlowProject[] {
  const viewports = { ...DEFAULT_VIEWPORTS, ...options.viewports }
  const { flowOptions: shared, ...use } = options.use ?? {}
  const projects: FlowProject[] = []
  for (const locale of options.locales) {
    const { flowOptions: own, ...localeUse } = options.perLocale?.(locale) ?? {}
    const signals = [...(shared?.signals ?? []), ...(own?.signals ?? [])]
    const flowOptions: FlowOptions = {
      ...shared,
      ...own,
      ...(signals.length ? { signals } : {})
    }
    for (const v of options.variants ?? DEFAULT_VARIANTS) {
      const variant = v.name ?? `${v.theme}-${v.form}`
      const mobile = v.form === 'mobile'
      projects.push({
        ...options.project,
        name: `${locale}-${variant}`,
        use: {
          ...(options.reducedMotion ? { reducedMotion: options.reducedMotion } : {}),
          locale: browserLocaleOf(options, locale),
          ...use,
          ...localeUse,
          viewport: viewports[v.form],
          deviceScaleFactor: options.deviceScaleFactor ?? 1,
          isMobile: mobile,
          hasTouch: mobile,
          colorScheme: v.theme,
          flowOptions: { ...flowOptions, locale, variant, theme: v.theme, form: v.form }
        }
      })
    }
  }
  return projects
}

export { c, type Caption, type CaptionKey } from '../core/captions.js'
export type { AnnotationKind, Manifest, FlowEntry, NextLink } from '../manifest/schema.js'
export { DEFAULT_A11Y_TAGS, type A11yAllowEntry, type A11yOptions } from './a11y.js'
export type { ImageOptions } from './encode.js'
export { FLOW_ID_ANNOTATION } from './identity.js'
export { A11Y_FILE, PASSED_SENTINEL, PROVIDER_OUTAGE_MARKER } from './recorder.js'
export {
  PAGE_ERROR,
  SERVER_ERROR,
  defaultErrorCode,
  defineSignal,
  matchesSignal,
  pageErrorSignal,
  serverErrorSignal,
  type ProviderOutage,
  type Signal,
  type SignalContext,
  type SignalMatch,
  type SignalMatchObject,
  type SignalPlugin,
  type SignalReport
} from './signals.js'
export type {
  AnnotationRef,
  ClickOpts,
  Flow,
  FlowInfo,
  FlowOptions,
  HighlightRef,
  HoverOpts,
  InitScript,
  NextLinkRef,
  PrepareContext,
  ShotOpts,
  SpawnedActor,
  Target,
  TypeOpts
} from './types.js'
export * as waits from './waits.js'
