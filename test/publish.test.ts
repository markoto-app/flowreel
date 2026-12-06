// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resolveConfig, type Config } from '../src/core/config.js'
import { check } from '../src/publish/check.js'
import { publish, publishAnnotations, publishSummaryMarkdown } from '../src/publish/publish.js'

let root: string
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'publish-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

const exists = (p: string): Promise<boolean> =>
  readFile(p).then(
    () => true,
    () => false
  )

async function frame(file: string, shade: number): Promise<void> {
  await sharp({
    create: { width: 40, height: 30, channels: 4, background: { r: shade, g: shade, b: shade, alpha: 1 } }
  })
    .webp({ lossless: true })
    .toFile(file)
}

interface VariantSpec {
  slug: string
  locale?: string
  variant?: string
  passed?: boolean | number
  outage?: string
  next?: string
  captionKey?: string
  title?: string
}

async function variant(spec: VariantSpec): Promise<void> {
  const locale = spec.locale ?? 'de'
  const name = spec.variant ?? 'light-desktop'
  const dir = path.join(root, 'raw', spec.slug, locale, name)
  await mkdir(dir, { recursive: true })
  await frame(path.join(dir, '01.webp'), 200)
  const manifest = {
    version: 3,
    generator: 'test',
    title: spec.title ?? spec.slug,
    slug: spec.slug,
    locale,
    variant: name,
    theme: name.startsWith('dark') ? 'dark' : 'light',
    form: name.endsWith('mobile') ? 'mobile' : 'desktop',
    viewport: { w: 40, h: 30 },
    entries: [
      {
        kind: 'outcome',
        caption: 'Done',
        ...(spec.captionKey ? { captionKey: spec.captionKey } : {}),
        file: '01.webp',
        cursor: null,
        path: '/'
      }
    ],
    ...(spec.next ? { next: { slug: spec.next, why: 'next' } } : {})
  }
  await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest))
  if (spec.passed !== false && spec.outage === undefined) {
    await writeFile(
      path.join(dir, '.passed'),
      JSON.stringify({ retry: typeof spec.passed === 'number' ? spec.passed : 0 })
    )
  }
  if (spec.outage !== undefined) await writeFile(path.join(dir, '.skipped-provider-unavailable'), spec.outage)
}

const config = (over: Config = {}) => resolveConfig({ outputDir: 'raw', publish: { dir: 'pub' }, ...over }, root)
const pub = (...parts: string[]): string => path.join(root, 'pub', ...parts)

describe('publish', () => {
  it('copies passed variants, writes index.json, never the sentinel', async () => {
    await variant({ slug: 'share', title: 'Share it' })
    await variant({ slug: 'share', variant: 'dark-mobile', title: 'Share it' })
    const result = await publish(config())
    expect(result.exitCode).toBe(0)
    expect(result.published).toHaveLength(2)
    expect((await readdir(pub('share', 'de', 'light-desktop'))).sort()).toEqual(['01.webp', 'manifest.json'])
    const index = JSON.parse(await readFile(pub('share', 'index.json'), 'utf8')) as unknown
    expect(index).toEqual({
      version: 1,
      slug: 'share',
      title: 'Share it',
      variants: [
        { locale: 'de', variant: 'dark-mobile', theme: 'dark', form: 'mobile' },
        { locale: 'de', variant: 'light-desktop', theme: 'light', form: 'desktop' }
      ]
    })
  })

  it('keeps the last good output of a variant that did not pass', async () => {
    await variant({ slug: 'share' })
    await publish(config())
    const before = await readFile(pub('share', 'de', 'light-desktop', '01.webp'))
    await rm(path.join(root, 'raw'), { recursive: true })
    await variant({ slug: 'share', passed: false })
    await frame(path.join(root, 'raw', 'share', 'de', 'light-desktop', '01.webp'), 10)
    const result = await publish(config())
    expect(result.failed).toEqual([{ slug: 'share', locale: 'de', variant: 'light-desktop', lastGood: true }])
    expect(await readFile(pub('share', 'de', 'light-desktop', '01.webp'))).toEqual(before)
  })

  it('exits 1 when no variant passed', async () => {
    await variant({ slug: 'share', passed: false })
    expect((await publish(config())).exitCode).toBe(1)
  })

  it('reports provider-outage skips and flaky passes without failing', async () => {
    await variant({ slug: 'draw', outage: 'image provider down' })
    await variant({ slug: 'share', passed: 1 })
    const result = await publish(config())
    expect(result.exitCode).toBe(0)
    expect(result.skipped).toEqual([
      { slug: 'draw', locale: 'de', variant: 'light-desktop', reason: 'image provider down' }
    ])
    expect(result.flaky).toEqual([{ slug: 'share', locale: 'de', variant: 'light-desktop', retry: 1 }])
    expect(publishSummaryMarkdown(result)).toContain('#### Flaky (passed on a retry)')
    expect(publishAnnotations(result)).toContain('::warning title=Flaky flow::share/de/light-desktop passed on retry 1')
  })

  it('mirrors the run: removes flows and variants nothing records any more', async () => {
    await variant({ slug: 'share' })
    await variant({ slug: 'share', variant: 'dark-desktop' })
    await variant({ slug: 'old' })
    await publish(config())
    await rm(path.join(root, 'raw', 'old'), { recursive: true })
    await rm(path.join(root, 'raw', 'share', 'de', 'dark-desktop'), { recursive: true })
    const result = await publish(config())
    expect(result.collected.sort()).toEqual(['old', 'share/de/dark-desktop'])
    expect(await exists(pub('old', 'index.json'))).toBe(false)
    expect(JSON.parse(await readFile(pub('share', 'index.json'), 'utf8'))).toMatchObject({
      variants: [{ variant: 'light-desktop' }]
    })
  })

  it('with docs: publishes only embedded flows and fails on an embed without output', async () => {
    await mkdir(path.join(root, 'docs', 'guide'), { recursive: true })
    await writeFile(
      path.join(root, 'docs', 'guide', 'share.md'),
      '# Share\n\n<FlowPlayer id="share" />\n<FlowPlayer id="ghost" />\n'
    )
    await variant({ slug: 'share' })
    await variant({ slug: 'not-embedded' })
    const result = await publish(config({ docs: { dir: 'docs' } }))
    expect(result.published.map(p => p.slug)).toEqual(['share'])
    expect(result.missingEmbeds).toEqual([{ id: 'ghost', files: ['guide/share.md'] }])
    expect(result.exitCode).toBe(1)
    expect(await exists(pub('not-embedded', 'index.json'))).toBe(false)
    const all = await publish(config({ docs: { dir: 'docs' } }), { all: true })
    expect(all.published.map(p => p.slug).sort()).toEqual(['not-embedded', 'share'])
  })

  it('refuses a passed variant with an invalid manifest and keeps the published one', async () => {
    await variant({ slug: 'share' })
    await writeFile(path.join(root, 'raw', 'share', 'de', 'light-desktop', 'manifest.json'), '{"version": 2}')
    const result = await publish(config())
    expect(result.invalid).toHaveLength(1)
    expect(result.exitCode).toBe(1)
  })
})

describe('check', () => {
  it('finds unresolved next links and missing translations, strict under CI', async () => {
    await mkdir(path.join(root, 'captions'), { recursive: true })
    await writeFile(path.join(root, 'captions', 'fr.json'), '{"a.known": "connu"}')
    await variant({ slug: 'share', next: 'nowhere', captionKey: 'a.unknown' })
    const cfg = config({ locales: ['de', 'fr'], captions: { dir: 'captions', sourceLocale: 'de' } })
    const loose = await check(cfg, { strict: false })
    expect(loose.problems.map(p => [p.level, p.kind])).toEqual([
      ['error', 'unresolved-next'],
      ['warning', 'missing-translation']
    ])
    expect(loose.missingTranslations).toEqual({ fr: ['a.unknown'] })
    const strict = await check(cfg, { strict: true })
    expect(strict.problems.find(p => p.kind === 'missing-translation')?.level).toBe('error')
  })

  it('passes a consistent suite', async () => {
    await variant({ slug: 'share', next: 'other' })
    await variant({ slug: 'other' })
    expect(await check(config(), { strict: true })).toEqual({ problems: [], missingTranslations: {}, exitCode: 0 })
  })

  it('docs: every embed needs a recorded flow, next links need an embedding page', async () => {
    await mkdir(path.join(root, 'docs'), { recursive: true })
    await writeFile(path.join(root, 'docs', 'a.md'), '::flow{id="share"}\n::flow{id="ghost"}')
    await variant({ slug: 'share', next: 'other' })
    await variant({ slug: 'other' })
    const result = await check(config({ docs: { dir: 'docs' } }), { strict: true })
    expect(result.problems.map(p => p.kind).sort()).toEqual(['missing-flow', 'unresolved-next'])
  })
})
