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

/**
 * How the address bar names a recorded host: a map from the recorded host
 * (`host:port` or the bare hostname) to the host shown, or a function. A
 * function returning null shows no host; an unmapped host (or a function
 * returning undefined) is shown as recorded.
 */
export type DisplayHosts = Readonly<Record<string, string>> | ((host: string) => string | null | undefined)

export interface FrameAddressOptions {
  queryAllowlist?: readonly string[]
  idPatterns?: readonly IdPattern[]
  displayHosts?: DisplayHosts
}

/** The host a frame's address bar shows for a recorded host, after the display mapping. */
export function displayHost(host: string, hosts: DisplayHosts | undefined): string | null {
  if (!hosts) return host
  if (typeof hosts === 'function') {
    const mapped = hosts(host)
    return mapped === undefined ? host : mapped
  }
  const hostname = host.replace(/:\d+$/, '')
  return hosts[host] ?? hosts[hostname] ?? host
}

/**
 * What a frame stores for its address bar: the displayed host (null for a
 * non-http page, or when the mapping hides it) and the path with only
 * allow-listed query parameters, with the run's random ids normalised. The
 * stored path is the one the player shows, so a published manifest never
 * carries an id that changes from run to run.
 */
export function frameAddress(url: string, options: FrameAddressOptions = {}): { host: string | null; path: string } {
  const path = normalizeIds(addressBarPath(url, options.queryAllowlist ?? []), options.idPatterns ?? [])
  let host: string | null = null
  try {
    const parsed = new URL(url)
    if (parsed.protocol.startsWith('http') && parsed.host) host = displayHost(parsed.host, options.displayHosts)
  } catch {
    host = null
  }
  return { host, path }
}
