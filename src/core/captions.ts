// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Captions are written once, in the suite's source language. A project with
// one locale may write plain strings; a suite with several locales writes
// keys with a source-language default, `c('publish.click', 'Click Publish')`,
// resolved per project locale from one flat JSON catalog per locale
// (`<dir>/<locale>.json`). A missing translation falls back to the source
// text with a warning, and fails under CI.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { NAME } from '../name.js'

const CAPTION: unique symbol = Symbol.for(`${NAME}.caption`) as never

/** A caption written as a catalog key with its source-language text. */
export interface CaptionKey {
  readonly [CAPTION]: true
  readonly key: string
  readonly source: string
  readonly params?: Readonly<Record<string, string | number>>
}

/** What every verb accepts as a caption. */
export type Caption = string | CaptionKey

/** A caption key with its source-language default and optional `{name}` parameters. */
const KEY = /^[A-Za-z0-9_.-]+$/

export function c(key: string, source: string, params?: Record<string, string | number>): CaptionKey {
  if (!KEY.test(key)) throw new Error(`caption key "${key}" may only hold letters, digits, ".", "_", "-"`)
  return params ? { [CAPTION]: true, key, source, params } : { [CAPTION]: true, key, source }
}

export function isCaptionKey(value: unknown): value is CaptionKey {
  return typeof value === 'object' && value !== null && (value as Record<symbol, unknown>)[CAPTION] === true
}

/** Replace `{name}` placeholders; an unknown placeholder stays as written. */
export function interpolate(text: string, params: Readonly<Record<string, string | number>> = {}): string {
  return text.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, name: string) => {
    const value = params[name]
    return value === undefined ? whole : String(value)
  })
}

export type Catalog = Readonly<Record<string, string>>

/** Read `<dir>/<locale>.json` (a flat object of strings); a missing file is an empty catalog. */
export function readCatalog(dir: string, locale: string): Catalog {
  let text: string
  try {
    text = readFileSync(path.join(dir, `${locale}.json`), 'utf8')
  } catch {
    return {}
  }
  const data: unknown = JSON.parse(text)
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error(`caption catalog ${locale}.json must be a flat JSON object`)
  }
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== 'string') throw new Error(`caption catalog ${locale}.json: "${key}" is not a string`)
  }
  return data as Catalog
}

export interface ResolvedCaption {
  text: string
  key?: string
}

export interface CaptionResolverOptions {
  /** The project's locale. */
  locale: string
  /** Language the source texts are written in. */
  sourceLocale: string
  /** Every locale the suite records; more than one makes keys mandatory. */
  locales: readonly string[]
  /** Catalog of `locale` (ignored when it is the source locale). */
  catalog: Catalog
  /** Fail on a missing translation instead of warning (default: under CI). */
  strict: boolean
  warn: (message: string) => void
}

export function createCaptionResolver(options: CaptionResolverOptions): (caption: Caption) => ResolvedCaption {
  const warned = new Set<string>()
  return caption => {
    if (!isCaptionKey(caption)) {
      if (options.locales.length > 1) {
        throw new Error(
          `caption "${caption}" is a plain string, but the suite records ${options.locales.length} locales ` +
            `(${options.locales.join(', ')}): write it as c('<key>', ${JSON.stringify(caption)})`
        )
      }
      return { text: caption }
    }
    if (options.locale === options.sourceLocale) {
      return { text: interpolate(caption.source, caption.params), key: caption.key }
    }
    const translated = options.catalog[caption.key]
    if (translated === undefined) {
      const message = `caption "${caption.key}" has no ${options.locale} translation`
      if (options.strict) throw new Error(`${message} (strict under CI)`)
      if (!warned.has(caption.key)) {
        warned.add(caption.key)
        options.warn(`${message}; using the ${options.sourceLocale} source text`)
      }
      return { text: interpolate(caption.source, caption.params), key: caption.key }
    }
    return { text: interpolate(translated, caption.params), key: caption.key }
  }
}

/** Default catalog key of a flow's title (`{id}` is the flow id): `title.publish-a-widget`. */
export const DEFAULT_TITLE_KEY = 'title.{id}'

/** The catalog key of flow `id`'s title from a template holding `{id}`. */
export function titleKeyOf(template: string, id: string): string {
  if (!template.includes('{id}')) throw new Error(`captions.titleKey "${template}" must contain {id}`)
  const key = template.replaceAll('{id}', id)
  if (!KEY.test(key)) throw new Error(`captions.titleKey "${template}" may only hold letters, digits, ".", "_", "-"`)
  return key
}

/**
 * A flow's title for one locale. The test title is the source text; when the
 * locale's catalog (the source locale's too, if it has one) holds the flow's
 * title key, its text is the title and the manifest records the key, so
 * `check` then wants it in every other locale. Optional: a suite that never
 * translates titles keeps its test titles and gets no warnings.
 */
export function resolveFlowTitle(options: {
  id: string
  testTitle: string
  /** The title key template (`captions.titleKey`); null turns translation off. */
  titleKey: string | null
  catalog: Catalog
}): { title: string; titleKey?: string } {
  if (options.titleKey === null) return { title: options.testTitle }
  const key = titleKeyOf(options.titleKey, options.id)
  const translated = options.catalog[key]
  return translated === undefined ? { title: options.testTitle } : { title: translated, titleKey: key }
}

/** Whether the environment is CI (the variable most CI systems set). */
export function isCI(env: NodeJS.ProcessEnv = process.env): boolean {
  const value = env.CI
  return value !== undefined && value !== '' && value !== '0' && value.toLowerCase() !== 'false'
}
