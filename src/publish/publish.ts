// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// `publish`: make the published directory mirror the latest green run.
//
//   <outputDir>/<slug>/<locale>/<variant>/{NN.webp, manifest.json, .passed}
//   ↓
//   <publishDir>/<slug>/<locale>/<variant>/{NN.webp, manifest.json}
//   <publishDir>/<slug>/index.json
//
// Only variants with a `.passed` sentinel are copied. A variant whose test
// failed (or was skipped for a provider outage) keeps its last good published
// output. Flows without a source directory, flows no docs page embeds (when
// publishing embedded flows only) and variants a flow no longer records are
// removed. What happens to the directory afterwards (commit, bake into an
// image, upload) is the project's choice.
//
// Several suites (each its own config with a `suite` name) can publish into
// one directory: each flow's index.json names the suite that published it, and
// a suite replaces and removes only its own flows. Publishing them in one call
// (`publish([a, b])`, `--config a --config b`) also checks the docs' embeds
// against all of them together.

import fs from 'node:fs/promises'
import path from 'node:path'
import type { ResolvedConfig } from '../core/config.js'
import { INDEX_FILE, MANIFEST_FILE, PASSED_SENTINEL, PROVIDER_OUTAGE_MARKER } from '../core/files.js'
import { INDEX_VERSION, parseManifest, type FlowIndex, type IndexVariant } from '../manifest/schema.js'
import { annotation } from './annotations.js'
import { scanDocs, type EmbedIndex } from './embeds.js'
import { addStats, countFrames, emptyStats, syncVariant, type SyncStats } from './frames.js'
import { listDirs } from './skips.js'

export interface PublishOptions {
  /** Published directory (default: the config's `publish.dir`). */
  outDir?: string
  /** Override the config's git-friendly flag. */
  gitFriendly?: boolean
  /** Publish every passed flow, also those no docs page embeds. */
  all?: boolean
  log?: (line: string) => void
}

export interface VariantRef {
  slug: string
  locale: string
  variant: string
}

/** A flow a suite recorded whose published directory belongs to another suite (or to none). */
export interface SuiteConflict {
  slug: string
  /** The suite that recorded it (null: a config without `suite`). */
  suite: string | null
  /** The suite whose published flow it is (null: published without a suite). */
  publishedBy: string | null
}

export interface PublishResult {
  published: VariantRef[]
  /** Variants whose test did not pass; their last good output (if any) stays. */
  failed: (VariantRef & { lastGood: boolean })[]
  /** Variants skipped for a declared provider outage. */
  skipped: (VariantRef & { reason: string })[]
  /** Variants that passed only on a retry. */
  flaky: (VariantRef & { retry: number })[]
  /** Variants whose passed output could not be read (invalid manifest). */
  invalid: (VariantRef & { error: string })[]
  /** Flow ids a docs page embeds that have no published output at all. */
  missingEmbeds: { id: string; files: string[] }[]
  /** Published directories removed (flow or variant). */
  collected: string[]
  /** Flows recorded by one suite but published by another; left untouched. */
  conflicts: SuiteConflict[]
  frames: SyncStats
  /** Exit code: 0 ok, 1 nothing passed / an embedded flow has no output / invalid output / a suite conflict. */
  exitCode: number
}

const isDir = (p: string): Promise<boolean> =>
  fs.stat(p).then(
    s => s.isDirectory(),
    () => false
  )

async function readPassed(dir: string): Promise<{ retry: number } | null> {
  const text = await fs.readFile(path.join(dir, PASSED_SENTINEL), 'utf8').catch(() => null)
  if (text === null) return null
  try {
    const data = JSON.parse(text || '{}') as { retry?: unknown }
    return { retry: typeof data.retry === 'number' ? data.retry : 0 }
  } catch {
    return { retry: 0 }
  }
}

const emptyResult = (): PublishResult => ({
  published: [],
  failed: [],
  skipped: [],
  flaky: [],
  invalid: [],
  missingEmbeds: [],
  collected: [],
  conflicts: [],
  frames: emptyStats(),
  exitCode: 0
})

async function readJson(file: string): Promise<unknown> {
  const text = await fs.readFile(file, 'utf8').catch(() => null)
  if (text === null) return undefined
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

const suiteField = (value: unknown): string | null => {
  if (!value || typeof value !== 'object') return null
  const suite = (value as { suite?: unknown }).suite
  return typeof suite === 'string' ? suite : null
}

/** The suite that published `<dst>/<slug>` (from its index.json); null for none or no index. */
export async function publishedSuite(slugDir: string): Promise<string | null> {
  return suiteField(await readJson(path.join(slugDir, INDEX_FILE)))
}

/**
 * The suite whose run recorded `<src>/<slug>`, from the first manifest found;
 * undefined when no variant has a manifest (a run that failed early).
 */
async function recordedSuite(slugDir: string): Promise<string | null | undefined> {
  for (const locale of await listDirs(slugDir)) {
    for (const variant of await listDirs(path.join(slugDir, locale))) {
      const manifest = await readJson(path.join(slugDir, locale, variant, MANIFEST_FILE))
      if (manifest !== undefined) return suiteField(manifest)
    }
  }
  return undefined
}

/**
 * Publish one suite (`config`) or several suites in one go. With several, each
 * is published in turn into its own `publish.dir` (they may share one), and
 * the docs' embeds are checked against what all of them published.
 */
export async function publish(
  configs: ResolvedConfig | readonly ResolvedConfig[],
  options: PublishOptions = {}
): Promise<PublishResult> {
  const list: readonly ResolvedConfig[] = Array.isArray(configs) ? configs : [configs as ResolvedConfig]
  if (!list.length) throw new Error('publish: no config given')
  const total = emptyResult()
  const docsIndexes: EmbedIndex[] = []
  const dsts = new Set<string>()
  for (const config of list) {
    const { result, docs, dst } = await publishSuite(config, options)
    total.published.push(...result.published)
    total.failed.push(...result.failed)
    total.skipped.push(...result.skipped)
    total.flaky.push(...result.flaky)
    total.invalid.push(...result.invalid)
    total.collected.push(...result.collected)
    total.conflicts.push(...result.conflicts)
    addStats(total.frames, result.frames)
    if (docs) docsIndexes.push(docs)
    dsts.add(dst)
  }
  if (docsIndexes.length) {
    const published = new Set<string>()
    for (const dst of dsts) for (const slug of await listDirs(dst)) published.add(slug)
    const files = new Map<string, Set<string>>()
    for (const docs of docsIndexes) {
      for (const e of docs.embeds) files.set(e.id, (files.get(e.id) ?? new Set<string>()).add(e.file))
    }
    for (const [id, set] of files) if (!published.has(id)) total.missingEmbeds.push({ id, files: [...set] })
  }
  const nothingPassed = total.published.length === 0 && total.failed.length + total.invalid.length > 0
  if (nothingPassed || total.missingEmbeds.length || total.invalid.length || total.conflicts.length) total.exitCode = 1
  return total
}

async function publishSuite(
  config: ResolvedConfig,
  options: PublishOptions
): Promise<{ result: PublishResult; docs: EmbedIndex | null; dst: string }> {
  const log = options.log ?? ((): void => undefined)
  const src = config.outputDir
  const dst = options.outDir ? path.resolve(options.outDir) : config.publish.dir
  const gitFriendly = options.gitFriendly ?? config.publish.gitFriendly
  const docs = config.docs ? await scanDocs(config.docs) : null
  const embeddedOnly = !options.all && config.publish.embeddedOnly && docs !== null
  const suite = config.suite
  const label = suite ? `[${suite}] ` : ''
  const result = emptyResult()
  await fs.mkdir(dst, { recursive: true })
  // Flows this run copied, before their index.json names the suite.
  const copied = new Set<string>()
  // Whether this suite owns a published flow: only its own are replaced or removed.
  const owns = async (slugDir: string): Promise<boolean> =>
    copied.has(path.basename(slugDir)) || (await publishedSuite(slugDir)) === suite
  const embedded: ReadonlyMap<string, string> = docs?.routes ?? new Map<string, string>()
  const wanted = (slug: string): boolean => !embeddedOnly || embedded.has(slug)

  for (const slug of await listDirs(src)) {
    if (!wanted(slug)) continue
    // A raw directory shared by several suites: another suite's recordings are not ours to publish.
    const recordedBy = await recordedSuite(path.join(src, slug))
    if (recordedBy !== undefined && recordedBy !== suite) continue
    if ((await isDir(path.join(dst, slug))) && !(await owns(path.join(dst, slug)))) {
      const publishedBy = await publishedSuite(path.join(dst, slug))
      result.conflicts.push({ slug, suite, publishedBy })
      log(
        `${label}CONFLICT ${slug}: published by ${publishedBy ? `suite "${publishedBy}"` : 'no suite'}; left untouched`
      )
      continue
    }
    for (const locale of await listDirs(path.join(src, slug))) {
      for (const variant of await listDirs(path.join(src, slug, locale))) {
        const ref = { slug, locale, variant }
        const srcDir = path.join(src, slug, locale, variant)
        const dstDir = path.join(dst, slug, locale, variant)
        const passed = await readPassed(srcDir)
        if (!passed) {
          const reason = await fs.readFile(path.join(srcDir, PROVIDER_OUTAGE_MARKER), 'utf8').catch(() => null)
          const lastGood = await isDir(dstDir)
          if (reason !== null) result.skipped.push({ ...ref, reason: reason.trim() || 'provider unavailable' })
          else result.failed.push({ ...ref, lastGood })
          log(
            `SKIP ${slug}/${locale}/${variant}: ${reason !== null ? 'provider unavailable' : 'test did not pass'} (${lastGood ? 'keeping last good output' : 'no published output to keep'})`
          )
          continue
        }
        try {
          parseManifest(JSON.parse(await fs.readFile(path.join(srcDir, MANIFEST_FILE), 'utf8')))
        } catch (error) {
          result.invalid.push({ ...ref, error: error instanceof Error ? error.message : String(error) })
          log(`INVALID ${slug}/${locale}/${variant}: keeping last good output`)
          continue
        }
        addStats(
          result.frames,
          await syncVariant(srcDir, dstDir, {
            gitFriendly,
            tolerance: config.publish.tolerance,
            idPatterns: config.idPatterns
          })
        )
        result.published.push(ref)
        copied.add(slug)
        if (passed.retry > 0) result.flaky.push({ ...ref, retry: passed.retry })
      }
    }
  }

  // Garbage collection of what nothing produces any more, among this suite's own flows.
  for (const slug of await listDirs(dst)) {
    const slugDst = path.join(dst, slug)
    const slugSrc = path.join(src, slug)
    if (!(await owns(slugDst))) continue
    if (!wanted(slug) || !(await isDir(slugSrc))) {
      result.frames.removed += await countFrames(slugDst)
      await fs.rm(slugDst, { recursive: true, force: true })
      result.collected.push(slug)
      log(`GC ${slug}: ${wanted(slug) ? 'no source directory' : 'no docs page embeds it'}`)
      continue
    }
    for (const locale of await listDirs(slugDst)) {
      for (const variant of await listDirs(path.join(slugDst, locale))) {
        if (await isDir(path.join(slugSrc, locale, variant))) continue
        const dir = path.join(slugDst, locale, variant)
        result.frames.removed += await countFrames(dir)
        await fs.rm(dir, { recursive: true, force: true })
        result.collected.push(`${slug}/${locale}/${variant}`)
        log(`GC ${slug}/${locale}/${variant}: the flow no longer records this variant`)
      }
      if ((await listDirs(path.join(slugDst, locale))).length === 0)
        await fs.rm(path.join(slugDst, locale), { recursive: true, force: true })
    }
    await writeFlowIndex(slugDst, slug, suite)
  }
  return { result, docs, dst }
}

/** Write `<slug>/index.json` from the variants published for the flow; rewritten only when it changed. */
async function writeFlowIndex(slugDir: string, slug: string, suite: string | null): Promise<void> {
  const variants: IndexVariant[] = []
  const titles = new Map<string, string>()
  for (const locale of await listDirs(slugDir)) {
    for (const variant of await listDirs(path.join(slugDir, locale))) {
      const text = await fs.readFile(path.join(slugDir, locale, variant, MANIFEST_FILE), 'utf8').catch(() => null)
      if (text === null) continue
      const manifest = parseManifest(JSON.parse(text))
      titles.set(`${locale}/${variant}`, manifest.title)
      variants.push({
        locale,
        variant,
        ...(manifest.theme ? { theme: manifest.theme } : {}),
        ...(manifest.form ? { form: manifest.form } : {})
      })
    }
  }
  const file = path.join(slugDir, INDEX_FILE)
  if (variants.length === 0) {
    await fs.rm(file, { force: true })
    return
  }
  variants.sort((a, b) => a.locale.localeCompare(b.locale) || a.variant.localeCompare(b.variant))
  // The title of the first variant in sort order, so the file does not depend on directory order.
  const first = variants[0]
  const title = (first && titles.get(`${first.locale}/${first.variant}`)) ?? slug
  const index: FlowIndex = { version: INDEX_VERSION, slug, ...(suite ? { suite } : {}), title, variants }
  const next = `${JSON.stringify(index, null, 2)}\n`
  const current = await fs.readFile(file, 'utf8').catch(() => null)
  if (current !== next) await fs.writeFile(file, next)
}

const refName = (r: VariantRef): string => `${r.slug}/${r.locale}/${r.variant}`

/** The Markdown summary (for `$GITHUB_STEP_SUMMARY` or a pull request body). */
export function publishSummaryMarkdown(result: PublishResult): string {
  const f = result.frames
  const lines = [
    '### Flows published',
    '',
    `Variants published: ${result.published.length}; did not pass (last good output kept): ${result.failed.length}; skipped for a provider outage: ${result.skipped.length}.`,
    '',
    '| Frames | |',
    '|---|---:|',
    `| unchanged (identical bytes, not rewritten) | ${f.unchanged} |`,
    `| kept (new bytes that look the same, published file kept) | ${f.kept} |`,
    `| replaced | ${f.replaced} |`,
    `| added | ${f.added} |`,
    `| removed | ${f.removed} |`,
    '',
    `Manifests written: ${f.manifestsWritten}.`
  ]
  const section = (title: string, items: string[]): void => {
    if (items.length) lines.push('', `#### ${title}`, '', ...items.map(i => `- ${i}`))
  }
  section(
    'Flaky (passed on a retry)',
    result.flaky.map(r => `\`${refName(r)}\` (retry ${r.retry})`)
  )
  section(
    'Did not pass',
    result.failed.map(r => `\`${refName(r)}\`${r.lastGood ? ' (last good output kept)' : ' (nothing published)'}`)
  )
  section(
    'Skipped: provider unavailable',
    result.skipped.map(r => `\`${refName(r)}\`: ${r.reason}`)
  )
  section(
    'Invalid output',
    result.invalid.map(r => `\`${refName(r)}\`: ${r.error.split('\n')[0] ?? ''}`)
  )
  section(
    'Published by another suite (left untouched)',
    result.conflicts.map(
      c =>
        `\`${c.slug}\`: recorded by ${c.suite ? `suite "${c.suite}"` : 'a config without suite'}, published by ${c.publishedBy ? `suite "${c.publishedBy}"` : 'no suite'}`
    )
  )
  section(
    'Embedded but never published',
    result.missingEmbeds.map(m => `\`${m.id}\` (${m.files.join(', ')})`)
  )
  return lines.join('\n')
}

/** GitHub Actions annotations for the run. */
export function publishAnnotations(result: PublishResult): string[] {
  return [
    ...result.missingEmbeds.map(m =>
      annotation('error', 'Embedded flow has no output', `${m.id} (${m.files.join(', ')})`)
    ),
    ...result.invalid.map(r => annotation('error', 'Invalid flow output', `${refName(r)}: ${r.error}`)),
    ...result.conflicts.map(c =>
      annotation('error', 'Flow published by another suite', `${c.slug} (published by ${c.publishedBy ?? 'no suite'})`)
    ),
    ...result.failed.map(r =>
      annotation('warning', 'Flow did not pass', `${refName(r)}${r.lastGood ? ': last good output kept' : ''}`)
    ),
    ...result.skipped.map(r =>
      annotation('warning', 'Flow skipped (provider unavailable)', `${refName(r)}: ${r.reason}`)
    ),
    ...result.flaky.map(r => annotation('warning', 'Flaky flow', `${refName(r)} passed on retry ${r.retry}`))
  ]
}

/** The result as JSON-friendly data. */
export function publishSummaryJson(result: PublishResult): string {
  return `${JSON.stringify(result, null, 2)}\n`
}
