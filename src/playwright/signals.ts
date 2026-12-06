// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Failure signals: what fails a flow besides its assertions. A signal plugin
// watches an actor's page and reports what went wrong; reports are checked
// before every capture and at teardown. A flow declares the signals it
// provokes on purpose with `flow.expectSignal(name, match)`; every other
// report fails it, so "all flows passed" means the features worked, not only
// that the buttons existed.
//
// Two plugins ship and are on by default: uncaught page errors and 5xx answers
// from the configured origins. Anything app-specific (error toasts, banners)
// is a plugin the project registers.
//
// A flow that calls a live third-party provider can declare the provider's
// outage with `flow.allowProviderOutage(...)`: a 502/503/504 from one route
// carrying one registered error code. When the ONLY signals are such outages
// the flow ends skipped (its last published frames stay) instead of failing.
// The classification below is pure, so the rules are unit-tested.

import type { Page } from '@playwright/test'

/** Name of the built-in plugin reporting uncaught page errors. */
export const PAGE_ERROR = 'page-error'
/** Name of the built-in plugin reporting 5xx answers. */
export const SERVER_ERROR = 'server-error'

/** One report of a signal plugin. */
export interface Signal {
  /** Name of the plugin that reported it. */
  plugin: string
  /** `primary` or the label of a spawned actor. */
  actor: string
  /** One line for the failure message. */
  message: string
  /** What `expectSignal` patterns are tested against (default: `message`). */
  subject: string
  /** HTTP status, for signals about a response. */
  status?: number
  /** Request method (upper case), for signals about a response. */
  method?: string
  /** Request path (no origin, no query), for signals about a response. */
  path?: string
  /** Error code read from a response body, or null when there is none. */
  code?: string | null
}

export type SignalReport = Omit<Signal, 'plugin' | 'actor' | 'subject'> & { subject?: string }

export interface SignalContext {
  page: Page
  actor: string
  /** Record a failure signal. */
  report: (signal: SignalReport) => void
  /** Register work still in flight (e.g. reading a body) that must finish before signals are checked. */
  track: (work: Promise<unknown>) => void
}

export interface SignalPlugin {
  /** Unique name; `expectSignal(name)` refers to it. */
  name: string
  /** Called once per actor page, before the flow drives it. */
  install: (ctx: SignalContext) => void | Promise<void>
  /** Called before every capture and at teardown, e.g. to inspect the DOM. */
  check?: (ctx: SignalContext) => void | Promise<void>
}

/** Typed identity helper for signal plugins. */
export function defineSignal(plugin: SignalPlugin): SignalPlugin {
  return plugin
}

/**
 * What an expected signal must look like. Every given field must match:
 * `subject` (a RegExp tested against, or a string equal to, the signal's
 * `subject`), `method` (case-insensitive) and `status` (one or several) of a
 * response signal. A signal without a method or status never matches an
 * object that asks for one.
 */
export interface SignalMatchObject {
  subject?: RegExp | string
  method?: string
  status?: number | readonly number[]
}

/**
 * A RegExp tests the signal's `subject` (for `server-error` the request path,
 * without origin and query; for `page-error` the error message; for plugins
 * what they report, default their message); an object matches fields; a
 * function decides on the whole signal.
 */
export type SignalMatch = RegExp | SignalMatchObject | ((signal: Signal) => boolean)

/** A signal a flow provokes on purpose. */
export interface SignalExpectation {
  plugin: string
  /** Without it every report of the plugin is expected. */
  match?: SignalMatch
}

export interface ProviderOutage {
  /** Route that calls the provider, matched against the request path. */
  path: RegExp
  /** Registered error codes that mean "the provider is down". */
  codes: readonly string[]
  /** Other signals (e.g. the toast the UI shows for it) tolerated only alongside the outage. */
  tolerate?: readonly SignalExpectation[]
  /** Why the flow is skipped, e.g. "the image provider is unavailable". */
  reason: string
}

export interface SignalExpectations {
  expected: readonly SignalExpectation[]
  outages: readonly ProviderOutage[]
}

export interface SignalVerdict {
  /** Signals that fail the flow; empty when none. */
  failures: string[]
  /** Set when the flow saw a declared provider outage and nothing else failed it. */
  outage: ProviderOutage | null
}

/** 5xx statuses an upstream outage is answered with; a plain 500 is the app's own bug. */
const OUTAGE_STATUSES: ReadonlySet<number> = new Set([502, 503, 504])

function testSubject(pattern: RegExp | string, subject: string): boolean {
  if (typeof pattern === 'string') return pattern === subject
  pattern.lastIndex = 0
  return pattern.test(subject)
}

/** Whether `match` accepts `signal` (the plugin is compared by the caller). */
export function matchesSignal(match: SignalMatch | undefined, signal: Signal): boolean {
  if (match === undefined) return true
  if (typeof match === 'function') return match(signal)
  if (match instanceof RegExp) return testSubject(match, signal.subject)
  if (match.subject !== undefined && !testSubject(match.subject, signal.subject)) return false
  if (match.method !== undefined && signal.method?.toUpperCase() !== match.method.toUpperCase()) return false
  if (match.status !== undefined) {
    const wanted: readonly number[] = typeof match.status === 'number' ? [match.status] : match.status
    if (signal.status === undefined || !wanted.includes(signal.status)) return false
  }
  return true
}

function matches(expectation: SignalExpectation, signal: Signal): boolean {
  return expectation.plugin === signal.plugin && matchesSignal(expectation.match, signal)
}

function matchingOutage(signal: Signal, outages: readonly ProviderOutage[]): ProviderOutage | null {
  if (signal.plugin !== SERVER_ERROR || signal.status === undefined || !OUTAGE_STATUSES.has(signal.status)) return null
  const { code, path } = signal
  if (code === null || code === undefined || path === undefined) return null
  return outages.find(o => o.path.test(path) && o.codes.includes(code)) ?? null
}

export function describeSignal(signal: Signal): string {
  return `${signal.plugin} [${signal.actor}]: ${signal.message}`
}

export function classifySignals(signals: readonly Signal[], expect: SignalExpectations): SignalVerdict {
  const failures: string[] = []
  let outage: ProviderOutage | null = null
  const rest: Signal[] = []
  for (const signal of signals) {
    if (expect.expected.some(e => matches(e, signal))) continue
    const hit = matchingOutage(signal, expect.outages)
    if (hit) {
      outage ??= hit
      continue
    }
    rest.push(signal)
  }
  const tolerated = outage?.tolerate ?? []
  for (const signal of rest) {
    if (tolerated.some(e => matches(e, signal))) continue
    failures.push(describeSignal(signal))
  }
  return { failures, outage: failures.length ? null : outage }
}

/** The default error-code extractor: `{ data: { code } }` or `{ code }` (markoto's error body). */
export function defaultErrorCode(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const rec = body as { code?: unknown; data?: { code?: unknown } | null }
  const code = rec.data && typeof rec.data === 'object' ? rec.data.code : rec.code
  return typeof code === 'string' ? code : null
}

/** Whether a response URL belongs to one of the watched origins or URL patterns. */
export function isWatchedUrl(url: string, origins: readonly (string | RegExp)[]): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  return origins.some(o => {
    if (typeof o === 'string') {
      try {
        return new URL(o).origin === parsed.origin
      } catch {
        return false
      }
    }
    o.lastIndex = 0
    return o.test(url)
  })
}

/** Built-in: an uncaught exception in the page fails the flow (catches broken hydration, failed scripts). */
export function pageErrorSignal(): SignalPlugin {
  return {
    name: PAGE_ERROR,
    install: ({ page, report }) => {
      page.on('pageerror', error => {
        const message = `${error.name}: ${error.message}`.split('\n')[0] ?? error.name
        report({ message: `uncaught ${message}`, subject: error.message })
      })
    }
  }
}

/**
 * Built-in: a 5xx answer from a watched origin (default: the baseURL) fails the
 * flow. The subject is the request path (no origin, no query); the signal also
 * carries `method` and `status` for object matches; `errorCode` reads the body's error
 * code so a declared provider outage can be told from the app's own bug.
 */
export function serverErrorSignal(options: {
  origins: readonly (string | RegExp)[]
  errorCode?: (body: unknown) => string | null
}): SignalPlugin {
  const errorCode = options.errorCode ?? defaultErrorCode
  return {
    name: SERVER_ERROR,
    install: ({ page, report, track }) => {
      page.on('response', response => {
        if (response.status() < 500 || !isWatchedUrl(response.url(), options.origins)) return
        const url = new URL(response.url())
        const method = response.request().method()
        track(
          response
            .json()
            .then(
              (body: unknown) => errorCode(body),
              () => null
            )
            .then(code => {
              report({
                message: `${response.status()} on ${method} ${url.pathname}${code ? ` (${code})` : ''}`,
                subject: url.pathname,
                status: response.status(),
                method,
                path: url.pathname,
                code
              })
            })
        )
      })
    }
  }
}
