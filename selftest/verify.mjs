// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Runs after `playwright test -c selftest`: checks what the recorder wrote,
// that every expected failure failed for its own reason, and drives the CLI
// over the output. Exit 1 on the first broken rule.

import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { parseManifest, parseFlowIndex } from 'flowreel'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, '.output')
const published = path.join(here, '.published')
const cli = path.join(here, '..', 'dist', 'cli', 'main.js')
const variantDir = (slug, locale, variant) => path.join(out, slug, locale, variant)
const readJson = file => JSON.parse(readFileSync(file, 'utf8'))
let checks = 0
const ok = (cond, message) => {
  assert.ok(cond, message)
  checks++
}

// 1. Every expected failure failed for the reason it is about.
const report = readJson(path.join(here, '.test-results', 'report.json'))
const results = new Map()
const walk = suite => {
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests) results.set(`${t.projectName} ${spec.title}`, t)
  }
  for (const child of suite.suites ?? []) walk(child)
}
for (const suite of report.suites) walk(suite)
const reasons = {
  'en-signals Signal server error undeclared': /server-error \[primary\]: 500 on POST \/api\/fail/,
  'en-signals Signal server error after the last frame': /server-error \[primary\]: 500 on POST \/api\/fail/,
  'en-signals Signal page error undeclared': /page-error \[primary\]: uncaught Error: boom from the fixture app/,
  'en-signals Signal custom plugin undeclared': /error-banner \[primary\]: banner "Could not save"/,
  'en-signals Signal outage with another code fails': /503 on POST \/api\/provider \(provider\/unavailable\)/,
  'en-signals Target missing fails': /resolved to no visible box/,
  'en-signals Target ambiguous fails': /matches several elements/,
  'en-signals Caption plain string fails with several locales': /plain string, but the suite records 2 locales/,
  'en-signals Identity second owner': /duplicate flow id "shared-id"/,
  'en-a11y A11y contrast violation fails': /accessibility violation[\s\S]*color-contrast/,
  'en-a11y A11y contrast allowlist expired': /allowlist entry for color-contrast expired on 2020-01-01/
}
for (const [key, reason] of Object.entries(reasons)) {
  const t = results.get(key)
  ok(t, `no result for ${key}`)
  ok(t.expectedStatus === 'failed' && t.status === 'expected', `${key}: expected an expected failure, got ${t.status}`)
  const errors = t.results.flatMap(r => r.errors.map(e => e.message ?? '')).join('\n')
  ok(reason.test(errors), `${key}: failed for another reason:\n${errors}`)
}
const outageTest = results.get('en-signals Signal provider outage skips')
ok(outageTest?.results[0]?.status === 'skipped', 'the provider outage flow should end skipped')

// 2. What the recorder wrote.
const slug = 'open-the-details-page'
const variants = [
  ['en', 'light-desktop'],
  ['en', 'dark-mobile'],
  ['de', 'light-desktop'],
  ['de', 'dark-mobile']
]
for (const [locale, variant] of variants) {
  const dir = variantDir(slug, locale, variant)
  const manifest = parseManifest(readJson(path.join(dir, 'manifest.json')))
  ok(existsSync(path.join(dir, '.passed')), `${locale}/${variant}: .passed missing`)
  ok(manifest.slug === slug && manifest.locale === locale && manifest.variant === variant, 'manifest identity')
  const files = new Set(manifest.entries.flatMap(e => ('file' in e ? [e.file] : [])))
  const onDisk = readdirSync(dir).filter(f => f.endsWith('.webp'))
  ok(
    onDisk.length === files.size && onDisk.every(f => files.has(f)),
    `${locale}/${variant}: frames and manifest disagree`
  )
  ok(
    onDisk.every(f => /^\d{2}\.webp$/.test(f)),
    'frames are numbered NN.webp'
  )
  const kinds = manifest.entries.map(e => e.kind).join(',')
  ok(
    kinds === 'chapter,narration,approach,outcome,approach,approach,outcome,outcome',
    `${locale}/${variant}: entries ${kinds}`
  )
  const outcome = manifest.entries[6]
  ok(
    outcome.path === '/details?id=<id>',
    `address bar keeps only allow-listed query parameters, ids normalised: ${outcome.path}`
  )
  ok(outcome.host === 'app.example', `address bar host mapped by displayHosts: ${outcome.host}`)
  ok(outcome.hero === true && outcome.highlights?.length === 1, 'hero and highlight on the click outcome')
  ok(manifest.entries[2].annotations?.[0]?.kind === 'box', 'annotation kind recorded')
  ok(manifest.actors?.[0] === 'visitor' && manifest.entries[7].actor === 'visitor', 'spawned actor recorded')
  ok(manifest.next?.slug === 'save-a-form', 'next link recorded')
  ok(
    locale === 'de'
      ? manifest.title === 'Die Detailseite öffnen' && manifest.titleKey === 'title.open-the-details-page'
      : manifest.title === 'Open the details page' && manifest.titleKey === undefined,
    `${locale}: flow title through the catalog (${manifest.title})`
  )
  const chapter = manifest.entries[0]
  ok(chapter.textKey === 'intro.heading', 'caption key recorded')
  ok(
    chapter.text === (locale === 'de' ? 'Die Details finden' : 'Find the details'),
    `${locale}: caption resolved (${chapter.text})`
  )
  ok(
    manifest.entries[5].caption === (locale === 'de' ? 'Auf Open details klicken' : 'Click Open details'),
    'interpolation'
  )
  const mobile = variant.endsWith('mobile')
  ok(
    manifest.theme === (mobile ? 'dark' : 'light') && manifest.form === (mobile ? 'mobile' : 'desktop'),
    'theme and form'
  )
  ok(manifest.viewport.w === (mobile ? 390 : 1280) && manifest.viewport.h === (mobile ? 720 : 800), 'default viewports')
  ok((manifest.touch === true) === mobile, 'touch recorded for mobile')
  // The masked element (data-flowreel-mask at 100,100 200×40) is painted in the mask colour.
  const narration = manifest.entries[1]
  const { data, info } = await sharp(path.join(dir, narration.file)).raw().toBuffer({ resolveWithObject: true })
  const at = (x, y) => [
    ...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)
  ]
  ok(
    JSON.stringify(at(150, 120)) === JSON.stringify([255, 0, 255]),
    `masked region is not mask-coloured: ${at(150, 120)}`
  )
}
ok(!existsSync(path.join(out, slug, 'en', 'signals')), 'no stray variant directories')

const passed = name => existsSync(path.join(variantDir(name, 'en', 'signals'), '.passed'))
ok(
  passed('signal-server-error-declared') &&
    passed('signal-custom-plugin-declared') &&
    passed('signal-page-error-declared'),
  'declared signals pass'
)
for (const name of [
  'signal-server-error-undeclared',
  'signal-server-error-after-the-last-frame',
  'signal-page-error-undeclared',
  'signal-custom-plugin-undeclared',
  'target-missing-fails',
  'signal-provider-outage-skips'
]) {
  ok(!passed(name), `${name} must not have a .passed sentinel`)
}
ok(passed('target-missing-but-optional-passes') && passed('shared-id'), 'optional target and first id owner pass')
ok(
  readFileSync(
    path.join(variantDir('signal-provider-outage-skips', 'en', 'signals'), '.skipped-provider-unavailable'),
    'utf8'
  ) === 'the fixture provider is down',
  'outage marker holds the reason'
)
const a11yAllowed = readJson(path.join(variantDir('a11y-contrast-violation-allowed', 'en', 'a11y'), 'a11y.json'))
ok(
  a11yAllowed.frames[0].violations.some(v => v.rule === 'color-contrast') && a11yAllowed.failures.length === 0,
  'allowed violation recorded, not failing'
)
ok(
  a11yAllowed.frames[0].violations.every(v => v.nodes.every(n => n.html === undefined)),
  'no HTML snippets by default'
)
ok(
  existsSync(path.join(variantDir('a11y-contrast-violation-allowed', 'en', 'a11y'), '.passed')),
  'allowed violation passes'
)
ok(existsSync(path.join(variantDir('a11y-clean-page-passes', 'en', 'a11y'), '.passed')), 'clean page passes axe')

// What a frame records: the settle, the cursor contract.
{
  const dir = variantDir('settle-waits-for-a-transition', 'en', 'signals')
  ok(existsSync(path.join(dir, '.passed')), 'settle flow passed')
  const manifest = parseManifest(readJson(path.join(dir, 'manifest.json')))
  const outcome = manifest.entries.find(e => e.kind === 'outcome')
  const { data, info } = await sharp(path.join(dir, outcome.file)).raw().toBuffer({ resolveWithObject: true })
  const offset = (260 * info.width + 190) * info.channels
  const [r, g, b] = data.subarray(offset, offset + 3)
  ok(r < 12 && g < 12 && b > 243, `the outcome frame shows the panel at rest, not mid-fade: rgb(${r}, ${g}, ${b})`)
}
{
  const dir = variantDir('cursor-only-after-pointing', 'en', 'signals')
  ok(existsSync(path.join(dir, '.passed')), 'cursor flow passed')
  const entries = parseManifest(readJson(path.join(dir, 'manifest.json'))).entries
  ok(entries[0].cursor === null, `no cursor before the first pointer action: ${JSON.stringify(entries[0].cursor)}`)
  ok(
    entries.slice(1).every(e => e.cursor && e.cursor.x > 3 && e.cursor.y > 3),
    `cursor on the hovered element afterwards: ${JSON.stringify(entries.map(e => e.cursor))}`
  )
}

// 3. The CLI over this output.
rmSync(published, { recursive: true, force: true })
const run = (...args) =>
  spawnSync(process.execPath, [cli, ...args, '--config', path.join(here, 'flowreel.config.ts')], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_ACTIONS: '', GITHUB_STEP_SUMMARY: '' }
  })
const first = run('publish', '--json', path.join(here, '.test-results', 'publish.json'))
ok(first.status === 0, `publish exit ${first.status}\n${first.stdout}${first.stderr}`)
ok(
  readdirSync(published).sort().join(',') === 'open-the-details-page,save-a-form',
  `only embedded flows are published: ${readdirSync(published)}`
)
const index = parseFlowIndex(readJson(path.join(published, slug, 'index.json')))
// The index takes the title of the first variant in sort order (de, translated through the catalog).
ok(
  index.variants.length === 4 && index.title === 'Die Detailseite öffnen',
  `index.json lists the variants (${index.title})`
)
ok(!existsSync(path.join(published, slug, 'en', 'light-desktop', '.passed')), 'sentinel not published')
const second = run('publish', '--json', path.join(here, '.test-results', 'publish-2.json'))
ok(second.status === 0, 'second publish')
const stats = readJson(path.join(here, '.test-results', 'publish-2.json')).frames
ok(
  stats.replaced === 0 && stats.added === 0 && stats.kept === 0 && stats.unchanged > 0 && stats.manifestsWritten === 0,
  `republishing the same run leaves every file unchanged: ${JSON.stringify(stats)}`
)
const checked = run('check', '--strict')
ok(checked.status === 0, `check exit ${checked.status}\n${checked.stdout}`)
const skipped = run('skipped')
ok(
  skipped.status === 0 &&
    skipped.stdout.includes('`signal-provider-outage-skips` (1 variant): the fixture provider is down'),
  `skipped:\n${skipped.stdout}`
)
const usage = run('frobnicate')
ok(usage.status === 2, 'unknown command exits 2')
ok(
  execFileSync(process.execPath, [cli, '--version'], { encoding: 'utf8' }).trim() ===
    readJson(path.join(here, '..', 'package.json')).version,
  '--version'
)

console.log(`selftest/verify: ${checks} checks passed`)
