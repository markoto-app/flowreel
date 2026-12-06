// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// `check`: consistency of flows, docs and captions, without touching anything.
// - every flow a docs page embeds has output (raw run or published directory);
// - every "Try next" slug resolves (to an embedding docs page when docs are
//   configured, else to a recorded flow);
// - every caption key used in the source locale has a translation in each other
//   locale's catalog (missing keys are errors under CI, warnings locally).
//
// Given several configs (suites sharing a docs site or a published directory),
// the checks run over all of them together: an embed or a "Try next" link is
// fine when any suite recorded or published the flow.

import fs from 'node:fs/promises'
import path from 'node:path'
import { isCI, readCatalog } from '../core/captions.js'
import type { ResolvedConfig } from '../core/config.js'
import { MANIFEST_FILE } from '../core/files.js'
import { parseManifest, type Manifest } from '../manifest/schema.js'
import { scanDocs, type EmbedIndex } from './embeds.js'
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
  if (manifest.titleKey) keys.add(manifest.titleKey)
  return [...keys]
}

export async function check(
  configs: ResolvedConfig | readonly ResolvedConfig[],
  options: { strict?: boolean } = {}
): Promise<CheckResult> {
  const list: readonly ResolvedConfig[] = Array.isArray(configs) ? configs : [configs as ResolvedConfig]
  if (!list.length) throw new Error('check: no config given')
  const strict = options.strict ?? isCI()
  const problems: CheckProblem[] = []
  const seen = new Set<string>()
  const add = (problem: CheckProblem): void => {
    const key = `${problem.kind}\0${problem.message}`
    if (seen.has(key)) return
    seen.add(key)
    problems.push(problem)
  }

  const dirs = unique(list.flatMap(c => [c.outputDir, c.publish.dir]))
  const manifests = new Map<string, Awaited<ReturnType<typeof readManifests>>>()
  for (const dir of dirs) manifests.set(dir, await readManifests(dir))
  const all = [...manifests.values()].flat()
  const flows = new Set<string>()
  for (const dir of dirs) for (const slug of await listDirs(dir)) flows.add(slug)

  for (const m of all) {
    if (!m.manifest) add({ level: 'error', kind: 'invalid-manifest', message: `${m.where}: ${m.error ?? 'invalid'}` })
  }

  const docsIndexes: EmbedIndex[] = []
  const docsDirs = new Set<string>()
  for (const config of list) {
    if (!config.docs || docsDirs.has(config.docs.dir)) continue
    docsDirs.add(config.docs.dir)
    docsIndexes.push(await scanDocs(config.docs))
  }
  const routes = new Set(docsIndexes.flatMap(d => [...d.routes.keys()]))
  for (const docs of docsIndexes) {
    for (const e of docs.embeds) {
      if (!flows.has(e.id))
        add({ level: 'error', kind: 'missing-flow', message: `${e.file} embeds "${e.id}", which no run recorded` })
    }
  }

  const nexts = new Map<string, Set<string>>()
  for (const m of all) {
    const next = m.manifest?.next
    if (!next) continue
    const set = nexts.get(next.slug) ?? new Set<string>()
    set.add(m.manifest?.slug ?? m.where)
    nexts.set(next.slug, set)
  }
  const withDocs = docsIndexes.length > 0
  for (const [slug, from] of nexts) {
    const ok = withDocs ? routes.has(slug) : flows.has(slug)
    if (!ok) {
      add({
        level: 'error',
        kind: 'unresolved-next',
        message: `"Try next" link to "${slug}" from ${[...from].join(', ')} resolves to ${withDocs ? 'no docs page' : 'no recorded flow'}`
      })
    }
  }

  const missingTranslations: Record<string, string[]> = {}
  for (const config of list) {
    if (!config.captions) continue
    const keys = new Set<string>()
    for (const m of manifests.get(config.outputDir) ?? []) {
      // A raw directory shared by several suites: only this suite's manifests use its catalogs.
      if (m.manifest && (m.manifest.suite ?? null) === config.suite)
        for (const k of captionKeys(m.manifest)) keys.add(k)
    }
    for (const locale of config.locales) {
      if (locale === config.captions.sourceLocale) continue
      const catalog = readCatalog(config.captions.dir, locale)
      const missing = [...keys].filter(k => catalog[k] === undefined).sort()
      if (!missing.length) continue
      missingTranslations[locale] = unique([...(missingTranslations[locale] ?? []), ...missing]).sort()
      for (const k of missing) {
        add({
          level: strict ? 'error' : 'warning',
          kind: 'missing-translation',
          message: `${locale}: no translation for "${k}"`
        })
      }
    }
  }
  return { problems, missingTranslations, exitCode: problems.some(p => p.level === 'error') ? 1 : 0 }
}

const unique = <T>(items: readonly T[]): T[] => [...new Set(items)]
