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

import fs from 'node:fs/promises'
import path from 'node:path'
import type { ResolvedConfig } from '../core/config.js'
import { INDEX_FILE, MANIFEST_FILE, PASSED_SENTINEL, PROVIDER_OUTAGE_MARKER } from '../core/files.js'
import { INDEX_VERSION, parseManifest, type FlowIndex, type IndexVariant } from '../manifest/schema.js'
import { annotation } from './annotations.js'
import { scanDocs } from './embeds.js'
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
  frames: SyncStats
  /** Exit code: 0 ok, 1 nothing passed / an embedded flow has no output / invalid output. */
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

export async function publish(config: ResolvedConfig, options: PublishOptions = {}): Promise<PublishResult> {
  const log = options.log ?? ((): void => undefined)
  const src = config.outputDir
  const dst = options.outDir ? path.resolve(options.outDir) : config.publish.dir
  const gitFriendly = options.gitFriendly ?? config.publish.gitFriendly
  const docs = config.docs ? await scanDocs(config.docs) : null
  const embeddedOnly = !options.all && config.publish.embeddedOnly && docs !== null
  const result: PublishResult = {
    published: [],
    failed: [],
    skipped: [],
    flaky: [],
    invalid: [],
    missingEmbeds: [],
    collected: [],
    frames: emptyStats(),
    exitCode: 0
  }
  await fs.mkdir(dst, { recursive: true })
  const embedded: ReadonlyMap<string, string> = docs?.routes ?? new Map<string, string>()
  const wanted = (slug: string): boolean => !embeddedOnly || embedded.has(slug)

  for (const slug of await listDirs(src)) {
    if (!wanted(slug)) continue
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
        if (passed.retry > 0) result.flaky.push({ ...ref, retry: passed.retry })
      }
    }
  }

  // Garbage collection of what nothing produces any more.
  for (const slug of await listDirs(dst)) {
    const slugDst = path.join(dst, slug)
    const slugSrc = path.join(src, slug)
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
    await writeFlowIndex(slugDst, slug)
  }

  if (docs) {
    const published = new Set(await listDirs(dst))
    const files = new Map<string, string[]>()
    for (const e of docs.embeds) files.set(e.id, [...(files.get(e.id) ?? []), e.file])
    for (const [id, list] of files) if (!published.has(id)) result.missingEmbeds.push({ id, files: list })
  }

  const nothingPassed = result.published.length === 0 && result.failed.length + result.invalid.length > 0
  if (nothingPassed || result.missingEmbeds.length > 0 || result.invalid.length > 0) result.exitCode = 1
  return result
}

/** Write `<slug>/index.json` from the variants published for the flow; rewritten only when it changed. */
async function writeFlowIndex(slugDir: string, slug: string): Promise<void> {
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
  const index: FlowIndex = { version: INDEX_VERSION, slug, title, variants }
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
    `| kept (look the same, published file unchanged) | ${f.kept} |`,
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
