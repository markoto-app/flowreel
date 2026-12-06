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
 * returning undefined) is shown as recorded, or fails the recording when the
 * mapping is strict (`displayHostsStrict`).
 *
 * The config file is also loaded by `publish` and `check`, outside the
 * recording environment: when the recorded hosts come from environment
 * variables (ports of test servers), write a function that reads them when
 * called, not a map computed while the config loads.
 */
export type DisplayHosts = Readonly<Record<string, string>> | ((host: string) => string | null | undefined)

export interface FrameAddressOptions {
  queryAllowlist?: readonly string[]
  idPatterns?: readonly IdPattern[]
  displayHosts?: DisplayHosts
  /** An unmapped host throws instead of showing as recorded. */
  strictHosts?: boolean
}

/**
 * The host a frame's address bar shows for a recorded host, after the display
 * mapping. Strict: an unmapped host throws, so a test address never reaches
 * published frames.
 */
export function displayHost(host: string, hosts: DisplayHosts | undefined, strict = false): string | null {
  let mapped: string | null | undefined
  if (typeof hosts === 'function') mapped = hosts(host)
  else if (hosts) mapped = hosts[host] ?? hosts[host.replace(/:\d+$/, '')]
  if (mapped !== undefined) return mapped
  if (strict) {
    throw new Error(
      `no display host for "${host}" (displayHostsStrict is on): map it in the config's displayHosts ` +
        '(by host:port or hostname), or return null from a displayHosts function to hide it'
    )
  }
  return host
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
  let parsed: URL | null
  try {
    parsed = new URL(url)
  } catch {
    parsed = null
  }
  // Outside the try: a displayHosts function that throws (or a strict miss) fails the recording.
  const host =
    parsed?.protocol.startsWith('http') && parsed.host
      ? displayHost(parsed.host, options.displayHosts, options.strictHosts)
      : null
  return { host, path }
}
