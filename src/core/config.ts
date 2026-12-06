// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// The suite-wide configuration file (`<name>.config.ts`), read by both the
// recorder and the publisher so the two agree on paths and the URL scheme.
// Per-project values (locale, variant, page preparation) stay in Playwright's
// projects as the `flowOptions` option fixture.

import { existsSync } from 'node:fs'
import path from 'node:path'
import { createJiti } from 'jiti'
import { CONFIG_BASENAME, DEFAULT_OUTPUT_DIR, NAME } from '../name.js'
import type { DisplayHosts, IdPattern } from './address.js'
import { DEFAULT_TITLE_KEY, titleKeyOf } from './captions.js'

export interface FrameTolerance {
  /** A pixel differs when any RGBA channel moves by more than this. */
  channelDelta: number
  /** Edge of the square tiles differing pixels are counted in. */
  tile: number
  /** Frames differ when one tile holds at least this many differing pixels. */
  pixelsPerTile: number
}

export interface DocsConfig {
  /** Directory of the docs sources scanned for embeds. */
  dir: string
  /** File extensions scanned (default `.md`, `.mdx`, `.vue`). */
  extensions?: string[]
  /** Extra embed patterns; capture group 1 is the flow id. */
  patterns?: RegExp[]
  /** Docs route of a source file (path relative to `dir`, forward slashes). */
  route?: (relPath: string) => string
  /** Prefix of the default route mapper (default `/`). */
  routePrefix?: string
}

export interface PublishConfig {
  /** Directory the publisher writes (default `<name>-published`). */
  dir?: string
  /** Keep a published frame unless it changed visibly (for frames committed to git). */
  gitFriendly?: boolean
  /** Pixel rule of the git-friendly sync (default: markoto's numbers). */
  tolerance?: FrameTolerance
  /** Publish only flows a docs page embeds (default: true when `docs` is set). */
  embeddedOnly?: boolean
}

export interface CaptionsConfig {
  /** Directory holding `<locale>.json` catalogs. */
  dir: string
  /** Language the source texts in the specs are written in. */
  sourceLocale: string
  /**
   * Catalog key of a flow's title, `{id}` standing for the flow id (default
   * `title.{id}`); false: manifests always carry the test title. A locale whose
   * catalog holds the key gets that title in its manifests.
   */
  titleKey?: string | false
}

export interface Config {
  /**
   * Name of this suite, when several suites (each with its own config) publish
   * into one directory. A suite's `publish` replaces and removes only flows it
   * published itself (marked in each flow's `index.json`), and its manifests
   * carry the name. Lower-case letters, digits and dashes.
   */
  suite?: string
  /** Where runs write raw output (default `<name>-output`, never committed). */
  outputDir?: string
  /** Every locale the suite records. More than one makes caption keys mandatory. */
  locales?: string[]
  captions?: CaptionsConfig
  /** Patterns that replace random ids in the recorded (and shown) address-bar path, and in manifests when compared. */
  idPatterns?: IdPattern[]
  /**
   * The host each frame's address bar shows, by recorded host (`127.0.0.1:4173`
   * or `localhost`): a map or a function (null hides the host). Default: the
   * recorded host as is. `publish` and `check` load this file too, without the
   * recording's environment: when hosts come from environment variables, use a
   * function that reads them when called.
   */
  displayHosts?: DisplayHosts
  /**
   * Fail the recording on a host `displayHosts` does not map (default false:
   * it shows as recorded). Keeps test addresses out of published frames.
   */
  displayHostsStrict?: boolean
  /** Query parameters the address bar keeps (default none). */
  queryAllowlist?: string[]
  /** URL base the published directory is served under (documentation for players; default `/flows`). */
  baseUrl?: string
  docs?: DocsConfig
  publish?: PublishConfig
}

export interface ResolvedConfig {
  /** Directory of the config file (or the working directory without one); relative paths resolve from here. */
  root: string
  /** The config file, when one was found. */
  file: string | null
  suite: string | null
  outputDir: string
  locales: string[]
  captions: (Omit<CaptionsConfig, 'titleKey'> & { titleKey: string | null }) | null
  idPatterns: IdPattern[]
  displayHosts: DisplayHosts | undefined
  displayHostsStrict: boolean
  queryAllowlist: string[]
  baseUrl: string
  docs: (Required<Omit<DocsConfig, 'route'>> & { route: (relPath: string) => string }) | null
  publish: { dir: string; gitFriendly: boolean; tolerance: FrameTolerance; embeddedOnly: boolean }
}

/** markoto's calibration: measured on 300 pairs of release screenshots (see publish/frames.ts). */
export const DEFAULT_TOLERANCE: FrameTolerance = { channelDelta: 24, tile: 16, pixelsPerTile: 24 }

/** Typed identity helper for `<name>.config.ts`. */
export function defineConfig(config: Config): Config {
  return config
}

/** The default route of a docs file: `guide/index.md` → `<prefix>guide/`, `a/b.md` → `<prefix>a/b`. */
export function defaultDocsRoute(prefix = '/'): (relPath: string) => string {
  const base = prefix.endsWith('/') ? prefix : `${prefix}/`
  return relPath => {
    const parts = relPath
      .replaceAll('\\', '/')
      .replace(/\.[^./]+$/, '')
      .split('/')
      .filter(Boolean)
    if (parts.at(-1) === 'index') {
      parts.pop()
      return parts.length ? `${base}${parts.join('/')}/` : base
    }
    return `${base}${parts.join('/')}`
  }
}

export function resolveConfig(config: Config, root: string, file: string | null = null): ResolvedConfig {
  const abs = (p: string): string => path.resolve(root, p)
  const docs = config.docs
    ? {
        dir: abs(config.docs.dir),
        extensions: config.docs.extensions ?? ['.md', '.mdx', '.vue'],
        patterns: config.docs.patterns ?? [],
        routePrefix: config.docs.routePrefix ?? '/',
        route: config.docs.route ?? defaultDocsRoute(config.docs.routePrefix ?? '/')
      }
    : null
  const titleKey = config.captions?.titleKey === false ? null : (config.captions?.titleKey ?? DEFAULT_TITLE_KEY)
  if (titleKey !== null) titleKeyOf(titleKey, 'flow') // validates the template early
  const captions = config.captions
    ? { dir: abs(config.captions.dir), sourceLocale: config.captions.sourceLocale, titleKey }
    : null
  const locales = config.locales ?? []
  if (captions && locales.length && !locales.includes(captions.sourceLocale)) {
    throw new Error(
      `config: captions.sourceLocale "${captions.sourceLocale}" is not one of locales [${locales.join(', ')}]`
    )
  }
  if (locales.length > 1 && !captions) {
    throw new Error('config: a suite with several locales needs `captions` (catalog directory and source locale)')
  }
  if (config.suite !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(config.suite)) {
    throw new Error(`config: suite "${config.suite}" must be lower-case letters, digits and single dashes`)
  }
  return {
    root,
    file,
    suite: config.suite ?? null,
    outputDir: abs(config.outputDir ?? DEFAULT_OUTPUT_DIR),
    locales,
    captions,
    idPatterns: config.idPatterns ?? [],
    displayHosts: config.displayHosts,
    displayHostsStrict: config.displayHostsStrict ?? false,
    queryAllowlist: config.queryAllowlist ?? [],
    baseUrl: config.baseUrl ?? '/flows',
    docs,
    publish: {
      dir: abs(config.publish?.dir ?? `${NAME}-published`),
      gitFriendly: config.publish?.gitFriendly ?? false,
      tolerance: config.publish?.tolerance ?? DEFAULT_TOLERANCE,
      embeddedOnly: config.publish?.embeddedOnly ?? docs !== null
    }
  }
}

const EXTENSIONS = ['.ts', '.mts', '.js', '.mjs']

/** The nearest `<name>.config.*` from `start` upwards, or null. */
export function findConfigFile(start: string): string | null {
  let dir = path.resolve(start)
  for (;;) {
    for (const ext of EXTENSIONS) {
      const candidate = path.join(dir, `${CONFIG_BASENAME}${ext}`)
      if (existsSync(candidate)) return candidate
    }
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

const cache = new Map<string, Promise<ResolvedConfig>>()

/**
 * Load and resolve the config: `file` when given, else the nearest config file
 * from `cwd` upwards, else the defaults rooted at `cwd`.
 */
export function loadConfig(options: { cwd?: string; file?: string } = {}): Promise<ResolvedConfig> {
  const cwd = options.cwd ?? process.cwd()
  const file = options.file ? path.resolve(cwd, options.file) : findConfigFile(cwd)
  const key = file ?? `defaults:${cwd}`
  let pending = cache.get(key)
  if (!pending) {
    pending = (async () => {
      if (!file) return resolveConfig({}, path.resolve(cwd))
      if (!existsSync(file)) throw new Error(`config file not found: ${file}`)
      const jiti = createJiti(import.meta.url, { moduleCache: false })
      const loaded = await jiti.import<Config>(file, { default: true })
      return resolveConfig(loaded, path.dirname(file), file)
    })()
    cache.set(key, pending)
  }
  return pending
}
