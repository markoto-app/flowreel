// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// `check`: consistency of flows, docs and captions, without touching anything.
// - every flow a docs page embeds has output (raw run or published directory);
// - every "Try next" slug resolves (to an embedding docs page when docs are
//   configured, else to a recorded flow);
// - every caption key used in the source locale has a translation in each other
//   locale's catalog (missing keys are errors under CI, warnings locally).

import fs from 'node:fs/promises'
import path from 'node:path'
import { isCI, readCatalog } from '../core/captions.js'
import type { ResolvedConfig } from '../core/config.js'
import { MANIFEST_FILE } from '../core/files.js'
import { parseManifest, type Manifest } from '../manifest/schema.js'
import { scanDocs } from './embeds.js'
import { listDirs } from './skips.js'

export interface CheckProblem {
  level: 'error' | 'warning'
  kind: 'missing-flow' | 'unresolved-next' | 'missing-translation' | 'invalid-manifest'
  message: string
}

export interface CheckResult {
  problems: CheckProblem[]
  /** Locale → caption keys without a translation. */
  missingTranslations: Record<string, string[]>
  exitCode: number
}

async function readManifests(root: string): Promise<{ where: string; manifest: Manifest | null; error?: string }[]> {
  const out: { where: string; manifest: Manifest | null; error?: string }[] = []
  for (const slug of await listDirs(root)) {
    for (const locale of await listDirs(path.join(root, slug))) {
      for (const variant of await listDirs(path.join(root, slug, locale))) {
        const where = `${slug}/${locale}/${variant}`
        const text = await fs.readFile(path.join(root, slug, locale, variant, MANIFEST_FILE), 'utf8').catch(() => null)
        if (text === null) continue
        try {
          out.push({ where, manifest: parseManifest(JSON.parse(text)) })
        } catch (error) {
          out.push({ where, manifest: null, error: error instanceof Error ? error.message : String(error) })
        }
      }
    }
  }
  return out
}

/** Every caption key a manifest uses. */
export function captionKeys(manifest: Manifest): string[] {
  const keys = new Set<string>()
  for (const e of manifest.entries) {
    if ('captionKey' in e && e.captionKey) keys.add(e.captionKey)
    if ('textKey' in e && e.textKey) keys.add(e.textKey)
  }
  if (manifest.next?.whyKey) keys.add(manifest.next.whyKey)
  return [...keys]
}

export async function check(config: ResolvedConfig, options: { strict?: boolean } = {}): Promise<CheckResult> {
  const strict = options.strict ?? isCI()
  const problems: CheckProblem[] = []
  const raw = await readManifests(config.outputDir)
  const published = await readManifests(config.publish.dir)
  const flows = new Set([...(await listDirs(config.outputDir)), ...(await listDirs(config.publish.dir))])

  for (const m of [...raw, ...published]) {
    if (!m.manifest)
      problems.push({ level: 'error', kind: 'invalid-manifest', message: `${m.where}: ${m.error ?? 'invalid'}` })
  }

  const docs = config.docs ? await scanDocs(config.docs) : null
  if (docs) {
    for (const e of docs.embeds) {
      if (!flows.has(e.id))
        problems.push({
          level: 'error',
          kind: 'missing-flow',
          message: `${e.file} embeds "${e.id}", which no run recorded`
        })
    }
  }

  const nexts = new Map<string, Set<string>>()
  for (const m of [...raw, ...published]) {
    const next = m.manifest?.next
    if (!next) continue
    const set = nexts.get(next.slug) ?? new Set<string>()
    set.add(m.manifest?.slug ?? m.where)
    nexts.set(next.slug, set)
  }
  for (const [slug, from] of nexts) {
    const ok = docs ? docs.routes.has(slug) : flows.has(slug)
    if (!ok) {
      problems.push({
        level: 'error',
        kind: 'unresolved-next',
        message: `"Try next" link to "${slug}" from ${[...from].join(', ')} resolves to ${docs ? 'no docs page' : 'no recorded flow'}`
      })
    }
  }

  const missingTranslations: Record<string, string[]> = {}
  if (config.captions) {
    const keys = new Set<string>()
    for (const m of raw) if (m.manifest) for (const k of captionKeys(m.manifest)) keys.add(k)
    for (const locale of config.locales) {
      if (locale === config.captions.sourceLocale) continue
      const catalog = readCatalog(config.captions.dir, locale)
      const missing = [...keys].filter(k => catalog[k] === undefined).sort()
      if (missing.length) {
        missingTranslations[locale] = missing
        for (const k of missing) {
          problems.push({
            level: strict ? 'error' : 'warning',
            kind: 'missing-translation',
            message: `${locale}: no translation for "${k}"`
          })
        }
      }
    }
  }
  return { problems, missingTranslations, exitCode: problems.some(p => p.level === 'error') ? 1 : 0 }
}
