// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// What a frame's address bar shows, and how recorded paths are normalised so
// that random ids of a run do not churn published manifests.

/** One id pattern: every match of `pattern` in a recorded path is replaced by `replacement`. */
export interface IdPattern {
  pattern: RegExp
  replacement: string
}

/**
 * The address-bar text of a page URL: its path plus only the query parameters
 * on the allowlist (in their original order). Query strings can carry tokens
 * or personal data, so nothing is kept unless allowed. Non-http pages show `/`.
 */
export function addressBarPath(url: string, queryAllowlist: readonly string[] = []): string {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return '/'
  }
  if (!parsed.protocol.startsWith('http')) return '/'
  const kept = new URLSearchParams()
  for (const [key, value] of parsed.searchParams) {
    if (queryAllowlist.includes(key)) kept.append(key, value)
  }
  const query = kept.toString()
  return query ? `${parsed.pathname}?${query}` : parsed.pathname
}

/** Apply every id pattern (always globally) to `text`. */
export function normalizeIds(text: string, patterns: readonly IdPattern[]): string {
  let out = text
  for (const { pattern, replacement } of patterns) {
    const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
    out = out.replace(new RegExp(pattern.source, flags), replacement)
  }
  return out
}
