// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

import type { BrowserContext, BrowserContextOptions, Locator, Page } from '@playwright/test'
import type { Caption } from '../core/captions.js'
import type { AnnotationKind, Form, Theme } from '../manifest/schema.js'
import type { A11yOptions } from './a11y.js'
import type { ImageOptions } from './encode.js'
import type { ProviderOutage, SignalMatch, SignalPlugin } from './signals.js'

/** An element given as a CSS selector (resolved on the actor's page) or a Playwright locator. */
export type Target = string | Locator

/** A pulsing callout on an outcome frame ("look at what just appeared"). */
export interface HighlightRef {
  label: Caption
  target: Target
  /** Do not fail the flow when the target is not visible; the callout is left out. */
  optional?: boolean
}

/** A direction-anchoring callout on a click target (approach frames, also allowed on outcomes). */
export interface AnnotationRef extends HighlightRef {
  /** `arrow` (default), `box` or `pin`. */
  kind?: AnnotationKind
}

/** "Try next" link shown after the last slide; resolved to a docs page by the player's link resolver. */
export interface NextLinkRef {
  slug: string
  why: Caption
}

interface ActionBase {
  /** Callouts on the APPROACH frame (the thing the reader is about to act on). */
  annotations?: AnnotationRef[]
  /** Awaited between the action and the outcome frame (e.g. `waitForURL`). */
  after?: () => Promise<void>
  /** Bypass actionability checks (portal overlays that intercept pointer events); the approach frame has no cursor. */
  force?: boolean
  /** Extra regions masked in this action's frames. */
  mask?: Target[]
}

interface OutcomeOpts {
  /** Caption of the outcome frame, declarative ("The editor opens"). */
  result: Caption
  /** Callouts on the outcome frame. */
  highlights?: HighlightRef[]
  /** Mark the outcome as the flow's hero frame (the first marked one wins). */
  hero?: boolean
}

/**
 * `flow.click` options: either an outcome (`result`) or an explicit `chain: true`
 * (the next step's approach frame shows this click's consequence). A bare click
 * is a type error, by design: every action shows its consequence.
 */
export type ClickOpts = (ActionBase & OutcomeOpts & { chain?: false }) | (ActionBase & { chain: true })

export type TypeOpts = ActionBase & OutcomeOpts

export interface ShotOpts {
  /** Address-bar text for a frame whose page has no app URL; overrides the page path. */
  addressBar?: string
  highlights?: HighlightRef[]
  annotations?: AnnotationRef[]
  hero?: boolean
  mask?: Target[]
}

export interface HoverOpts {
  annotations?: AnnotationRef[]
  force?: boolean
  mask?: Target[]
}

export interface FlowInfo {
  id: string
  title: string
  locale: string
  variant: string
  theme: Theme
  form: Form
  /** `primary` or the spawned actor's label. */
  actor: string
}

export interface Flow {
  readonly info: FlowInfo
  /** Run an action, then capture an OUTCOME frame with the caption. */
  step: (caption: Caption, action: () => Promise<void>, opts?: ShotOpts) => Promise<void>
  /** Capture an OUTCOME frame of the current state, no action. */
  shot: (caption: Caption, opts?: ShotOpts) => Promise<void>
  /** Hover → APPROACH frame (cursor on target) → click → OUTCOME frame (`result`), unless `chain: true`. */
  click: (caption: Caption, target: Target, opts: ClickOpts) => Promise<void>
  /** Focus → APPROACH frame → type the text key by key → OUTCOME frame (`result`). */
  type: (caption: Caption, target: Target, text: string, opts: TypeOpts) => Promise<void>
  /** Hover without clicking → APPROACH frame ("hover X to reveal Y"). */
  hover: (caption: Caption, target: Target, opts?: HoverOpts) => Promise<void>
  /** Narration slide: text over a captured screenshot, cursor hidden. */
  narrate: (text: Caption) => Promise<void>
  /** Chapter card: text only, no screenshot. */
  heading: (text: Caption, level?: 2 | 3) => Promise<void>
  /** Suppress this actor's next capture (transient mid-fade states). */
  skipNext: () => void
  /** Set the flow's "Try next" link; later calls overwrite. */
  next: (link: NextLinkRef) => void
  /**
   * A second, independent actor: a fresh browser context (own cookies and
   * storage) with the same viewport, theme and preparation, whose frames go
   * into the same manifest stamped with `actor: label`. Closed at teardown.
   */
  spawn: (label: string, contextOptions?: BrowserContextOptions) => Promise<SpawnedActor>
  /**
   * Declare a failure signal this flow provokes on purpose: reports of plugin
   * `name` that `match` accepts (every report of it without `match`). Every
   * other signal still fails the flow. A RegExp (or the `subject` of an object
   * match) is tested against the signal's `subject`: for `server-error` the
   * request path without origin and query (`/api/save`), for `page-error` the
   * error message, for a plugin what it reports as subject (default: its
   * message). An object can also require the `method` and `status` of a
   * response signal; a function sees the whole signal.
   */
  expectSignal: (name: string, match?: SignalMatch) => void
  /**
   * Declare the outage signal of a live provider this flow calls: a 502/503/504
   * on `path` carrying one of `codes`. When such outages are the only signals,
   * the flow ends skipped and its published frames stay.
   */
  allowProviderOutage: (outage: ProviderOutage) => void
}

export interface SpawnedActor {
  flow: Flow
  page: Page
  context: BrowserContext
}

/** What `preparePage` receives besides the page. */
export interface PrepareContext {
  actor: string
  locale: string
  variant: string
  theme: Theme
  form: Form
}

export type InitScript = string | { path: string } | (() => void)

/** Per-project recorder options (`use: { flowOptions: {...} }`, or the defaults given to `withFlow`). */
export interface FlowOptions {
  /** Path of the config file (default: the nearest `<name>.config.*` from the Playwright config's directory). */
  config?: string
  /** Locale of the project's UI and captions (default: the config's first locale, else `en`). */
  locale?: string
  /** Variant directory name (default `<theme>-<form>`). */
  variant?: string
  /** Colour scheme of the variant (default: from Playwright's `colorScheme`, else `light`). */
  theme?: Theme
  /** Form factor of the variant (default: `mobile` when Playwright's `isMobile`, else `desktop`). */
  form?: Form
  /** Pre-seed the app's colour-mode preference in localStorage (value defaults to the theme). */
  colorMode?: { storageKey: string; value?: string }
  /** Elements hidden on every page (dev tools overlays and the like). */
  hideSelectors?: string[]
  /** localStorage entries set before any page script runs (dismissed tours, consent). */
  localStorage?: Record<string, string>
  /** More init scripts for every actor page. */
  initScripts?: InitScript[]
  /** Hook run on every actor page after the built-in preparation. */
  preparePage?: (page: Page, ctx: PrepareContext) => void | Promise<void>
  /** Fixed delay before each capture, in ms (default 150): lets a transition start after the action. */
  settleMs?: number
  /**
   * After the delay, wait at most this long (ms) for running finite CSS
   * animations and transitions to finish, in every frame of the page, so no
   * frame (and no axe run) catches a dialog half faded in. Default 2000; 0
   * turns the wait off. Endless animations (spinners) are not waited for.
   */
  animationTimeoutMs?: number
  /** Hook awaited before each capture, after the delay and the animation wait (e.g. wait for fonts or a spinner). */
  settle?: (page: Page) => Promise<void>
  /** Project signal plugins, checked in addition to the built-ins. */
  signals?: SignalPlugin[]
  /** Turn a built-in signal off (both are on by default). */
  builtinSignals?: { pageErrors?: boolean; serverErrors?: boolean }
  /** Origins or URL patterns whose 5xx answers fail a flow (default: the baseURL's origin). */
  serverErrorOrigins?: (string | RegExp)[]
  /** Reads a provider error code from a 5xx JSON body (default `{ data: { code } }` or `{ code }`). */
  errorCode?: (body: unknown) => string | null
  /** CSS selectors masked in every frame (elements with the mask attribute always are). */
  mask?: string[]
  /** Colour of masked regions (Playwright's default when unset). */
  maskColor?: string
  image?: ImageOptions
  /** Opt-in accessibility check on outcome frames. */
  a11y?: A11yOptions
  /** No `[flow]` log lines (timing still goes into a test annotation). */
  quiet?: boolean
}
