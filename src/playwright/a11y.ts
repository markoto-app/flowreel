// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Optional accessibility check: axe runs on every outcome frame (the states a
// reader is shown). By default an unlisted violation fails the flow; an
// allowlist entry carries a reason and an expiry date, and an expired entry
// fails like the violation it hid. Results land in `a11y.json` next to the
// manifest and as a Playwright attachment. HTML snippets are left out unless
// asked for, because they can carry on-screen data.

import type { Page } from '@playwright/test'

export const DEFAULT_A11Y_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] as const

export interface A11yAllowEntry {
  /** axe rule id, e.g. `color-contrast`. */
  rule: string
  /** Only nodes whose selector contains this text (default: every node). */
  target?: string
  /** Only this flow id (default: every flow). */
  flow?: string
  /** Why the violation is accepted for now. */
  reason: string
  /** Last day the entry applies, `YYYY-MM-DD`. */
  expires: string
}

export interface A11yOptions {
  /** Turn the check off for a project that inherits it (default true when the object is set). */
  enabled?: boolean
  /** axe tags (default WCAG 2.0/2.1 A + AA and 2.2 AA). */
  tags?: string[]
  /** Only check inside these selectors. */
  include?: string[]
  /** Never check inside these selectors. */
  exclude?: string[]
  /** `fail` (default): an unlisted violation fails the flow; `report`: only recorded. */
  mode?: 'fail' | 'report'
  allowlist?: A11yAllowEntry[]
  /** Keep the HTML snippet of each node in `a11y.json` (default false). */
  snippets?: boolean
}

export interface A11yNode {
  target: string
  html?: string
}

export interface A11yViolation {
  rule: string
  impact: string | null
  help: string
  helpUrl: string
  nodes: A11yNode[]
}

export interface A11yFrameResult {
  file: string
  caption: string
  violations: A11yViolation[]
}

export interface A11yVerdict {
  /** Violations no live allowlist entry covers (nodes reduced to the uncovered ones). */
  failing: A11yViolation[]
  /** Allowlist entries that matched a node but are expired. */
  expired: A11yAllowEntry[]
}

/** `YYYY-MM-DD` of `date` in UTC. */
export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function entryCovers(entry: A11yAllowEntry, rule: string, target: string, flow: string): boolean {
  if (entry.rule !== rule) return false
  if (entry.flow !== undefined && entry.flow !== flow) return false
  return entry.target === undefined || target.includes(entry.target)
}

/** Split violations into what fails the flow, given the allowlist and today's date. */
export function applyAllowlist(
  violations: readonly A11yViolation[],
  allowlist: readonly A11yAllowEntry[],
  flow: string,
  today: string
): A11yVerdict {
  for (const entry of allowlist) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.expires)) {
      throw new Error(`a11y allowlist entry for "${entry.rule}" needs expires as YYYY-MM-DD (got "${entry.expires}")`)
    }
    if (!entry.reason.trim()) throw new Error(`a11y allowlist entry for "${entry.rule}" needs a reason`)
  }
  const failing: A11yViolation[] = []
  const expired = new Set<A11yAllowEntry>()
  for (const violation of violations) {
    const uncovered = violation.nodes.filter(node => {
      const entries = allowlist.filter(e => entryCovers(e, violation.rule, node.target, flow))
      if (entries.length === 0) return true
      const live = entries.filter(e => e.expires >= today)
      if (live.length) return false
      for (const e of entries) expired.add(e)
      return true
    })
    if (uncovered.length) failing.push({ ...violation, nodes: uncovered })
  }
  return { failing, expired: [...expired] }
}

export function describeA11yFailures(verdict: A11yVerdict, frame: string): string[] {
  const lines = verdict.failing.map(
    v => `${frame}: ${v.rule} (${v.impact ?? 'n/a'}) ${v.help}: ${v.nodes.map(n => n.target).join(', ')}`
  )
  for (const e of verdict.expired)
    lines.push(`${frame}: allowlist entry for ${e.rule} expired on ${e.expires} (${e.reason})`)
  return lines
}

interface AxeLike {
  withTags(tags: string[]): AxeLike
  include(selector: string): AxeLike
  exclude(selector: string): AxeLike
  analyze(): Promise<{
    violations: Array<{
      id: string
      impact?: string | null
      help: string
      helpUrl: string
      nodes: Array<{ target: unknown[]; html: string }>
    }>
  }>
}

/** Run axe on the page as it is now. Needs the optional peer `@axe-core/playwright`. */
export async function runAxe(page: Page, options: A11yOptions): Promise<A11yViolation[]> {
  let mod: { AxeBuilder: new (args: { page: Page }) => AxeLike }
  try {
    mod = await import('@axe-core/playwright')
  } catch (cause) {
    throw new Error('the a11y check needs the optional peer dependency @axe-core/playwright', { cause })
  }
  let builder = new mod.AxeBuilder({ page }).withTags(options.tags ?? [...DEFAULT_A11Y_TAGS])
  for (const s of options.include ?? []) builder = builder.include(s)
  for (const s of options.exclude ?? []) builder = builder.exclude(s)
  const result = await builder.analyze()
  return result.violations.map(v => ({
    rule: v.id,
    impact: v.impact ?? null,
    help: v.help,
    helpUrl: v.helpUrl,
    nodes: v.nodes.map(n => ({
      target: n.target.map(t => (Array.isArray(t) ? t.join(' >>> ') : String(t))).join(' '),
      ...(options.snippets ? { html: n.html } : {})
    }))
  }))
}
