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

export interface FlowProjectsOptions {
  locales: string[]
  /** Default: the four of DEFAULT_VARIANTS. */
  variants?: readonly ProjectVariant[]
  /** Override the viewport per form factor. */
  viewports?: Partial<Record<Form, { width: number; height: number }>>
  /** Device scale factor (default 1). */
  deviceScaleFactor?: number
  /** Extra `use` for every project; its `flowOptions` are merged under each project's own. */
  use?: Partial<PlaywrightTestOptions> & Partial<FlowProjectOptions>
  /** Extra project settings (testDir, testMatch, ...) for every project. */
  project?: Omit<FlowProject, 'name' | 'use'>
}

/**
 * One Playwright project per locale × variant, named `<locale>-<variant>`,
 * with the viewport, touch and colour scheme of the variant. Mobile projects
 * get `isMobile` and `hasTouch` (Chromium only; Firefox does not support `isMobile`).
 */
export function flowProjects(options: FlowProjectsOptions): FlowProject[] {
  const viewports = { ...DEFAULT_VIEWPORTS, ...options.viewports }
  const { flowOptions: shared, ...use } = options.use ?? {}
  const projects: FlowProject[] = []
  for (const locale of options.locales) {
    for (const v of options.variants ?? DEFAULT_VARIANTS) {
      const variant = v.name ?? `${v.theme}-${v.form}`
      const mobile = v.form === 'mobile'
      projects.push({
        ...options.project,
        name: `${locale}-${variant}`,
        use: {
          ...use,
          viewport: viewports[v.form],
          deviceScaleFactor: options.deviceScaleFactor ?? 1,
          isMobile: mobile,
          hasTouch: mobile,
          colorScheme: v.theme,
          flowOptions: { ...shared, locale, variant, theme: v.theme, form: v.form }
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
  pageErrorSignal,
  serverErrorSignal,
  type ProviderOutage,
  type Signal,
  type SignalContext,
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
