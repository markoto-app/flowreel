// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// The `flow` fixture: turns a Playwright test into a recorded flow, a
// sequence of slides (chapter, narration, approach, outcome) a docs page
// embeds. Each click captures TWO frames, the approach (cursor on the target,
// imperative caption) and the outcome (the consequence, declarative caption).
//
// Output: `<outputDir>/<id>/<locale>/<variant>/NN.webp` + `manifest.json`,
// plus `.passed` only when the test passed as expected and no unexpected
// failure signal arrived. The variant directory is emptied when the test (or
// a retry) starts, so stale frames cannot survive and the passing attempt's
// frames are the ones left.

import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { Browser, BrowserContext, BrowserContextOptions, Locator, Page, TestInfo } from '@playwright/test'
import { frameAddress } from '../core/address.js'
import {
  createCaptionResolver,
  isCI,
  readCatalog,
  resolveFlowTitle,
  type Caption,
  type ResolvedCaption
} from '../core/captions.js'
import { loadConfig, type ResolvedConfig } from '../core/config.js'
import { A11Y_FILE, MANIFEST_FILE, PASSED_SENTINEL, PROVIDER_OUTAGE_MARKER } from '../core/files.js'
import { GENERATOR } from '../core/version.js'
import {
  ManifestSchema,
  SegmentSchema,
  type Annotation,
  type FlowEntry,
  type Form,
  type Highlight,
  type Manifest,
  type NextLink,
  type Theme
} from '../manifest/schema.js'
import { GLOBAL_PREFIX, MASK_ATTRIBUTE, NAME } from '../name.js'
import { applyAllowlist, describeA11yFailures, isoDay, runAxe, type A11yFrameResult } from './a11y.js'
import { encodeFrame, frameExtension } from './encode.js'
import { claimFlowId, flowIdOf } from './identity.js'
import {
  classifySignals,
  pageErrorSignal,
  serverErrorSignal,
  type ProviderOutage,
  type Signal,
  type SignalContext,
  type SignalExpectation,
  type SignalPlugin
} from './signals.js'
import type {
  AnnotationRef,
  Flow,
  FlowOptions,
  HighlightRef,
  PrepareContext,
  ShotOpts,
  SpawnedActor,
  Target
} from './types.js'
import { settleAnimations, waitForAnimations } from './waits.js'

export { A11Y_FILE, PASSED_SENTINEL, PROVIDER_OUTAGE_MARKER }
const OUTAGE_ANNOTATION = 'provider-unavailable'
const TIMING_ANNOTATION = `${NAME}-timing`

const CURSOR = `${GLOBAL_PREFIX}Cursor`
const CURSOR_PATH = `${GLOBAL_PREFIX}CursorPath`
const CURSOR_INSTALLED = `${GLOBAL_PREFIX}CursorInstalled`
const CURSOR_PRESSED = `${GLOBAL_PREFIX}CursorPressed`

// Records the last pointer position together with the path it was seen on, so
// a cursor from a previous page is dropped instead of drawn at a wrong spot,
// and whether a real press happened. Browsers send synthetic mouse moves at
// the last known pointer position (0,0 before anything pointed) after layout
// changes; a position alone therefore does not mean anything pointed.
const CURSOR_INIT_SCRIPT = `
  (() => {
    if (window.${CURSOR_INSTALLED}) return
    window.${CURSOR_INSTALLED} = true
    window.${CURSOR} = null
    window.${CURSOR_PATH} = null
    window.${CURSOR_PRESSED} = false
    const update = (e) => {
      if (typeof e.clientX !== 'number' || typeof e.clientY !== 'number') return
      window.${CURSOR} = { x: e.clientX, y: e.clientY }
      window.${CURSOR_PATH} = location.pathname
    }
    const press = (e) => {
      window.${CURSOR_PRESSED} = true
      update(e)
    }
    for (const type of ['mousemove', 'mouseup', 'pointermove']) addEventListener(type, update, true)
    for (const type of ['mousedown', 'pointerdown']) addEventListener(type, press, true)
  })()
`

type Point = { x: number; y: number }
type CaptureMode = 'narration' | 'approach' | 'outcome'

/** The Playwright fixtures the recorder reads. */
export interface RecorderDeps {
  page: Page
  browser: Browser
  baseURL: string | undefined
  isMobile: boolean
  hasTouch: boolean
  colorScheme: 'light' | 'dark' | 'no-preference' | null | undefined
  locale: string | undefined
  deviceScaleFactor: number | undefined
}

function log(options: FlowOptions, message: string): void {
  // eslint-disable-next-line no-console
  if (!options.quiet) console.log(message)
}

function warn(message: string): void {
  // eslint-disable-next-line no-console
  console.warn(message)
}

async function prepareActorPage(page: Page, options: FlowOptions, ctx: PrepareContext): Promise<void> {
  const storage: Record<string, string> = { ...options.localStorage }
  if (options.colorMode) storage[options.colorMode.storageKey] = options.colorMode.value ?? ctx.theme
  if (Object.keys(storage).length) {
    await page.addInitScript((entries: Record<string, string>) => {
      for (const [key, value] of Object.entries(entries)) {
        try {
          localStorage.setItem(key, value)
        } catch {
          // storage can be unavailable (opaque origins); nothing to seed then
        }
      }
    }, storage)
  }
  if (options.hideSelectors?.length) {
    const css = `${options.hideSelectors.join(',\n')} { display: none !important; }`
    await page.addInitScript((text: string) => {
      const inject = (): void => {
        const style = document.createElement('style')
        style.textContent = text
        ;((document.head as HTMLElement | null) ?? document.documentElement).appendChild(style)
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject, { once: true })
      else inject()
    }, css)
  }
  for (const script of options.initScripts ?? []) await page.addInitScript(script)
  await page.addInitScript(CURSOR_INIT_SCRIPT)
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) page.evaluate(CURSOR_INIT_SCRIPT).catch(() => undefined)
  })
  if (options.preparePage) await options.preparePage(page, ctx)
}

export async function recordFlow(
  deps: RecorderDeps,
  options: FlowOptions,
  use: (flow: Flow) => Promise<void>,
  testInfo: TestInfo
): Promise<void> {
  const configDir = testInfo.config.configFile ? path.dirname(testInfo.config.configFile) : testInfo.config.rootDir
  const config: ResolvedConfig = await loadConfig({
    cwd: configDir,
    ...(options.config ? { file: options.config } : {})
  })
  const id = flowIdOf(testInfo)
  const theme: Theme = options.theme ?? (deps.colorScheme === 'dark' ? 'dark' : 'light')
  const form: Form = options.form ?? (deps.isMobile ? 'mobile' : 'desktop')
  const locale = options.locale ?? config.locales[0] ?? 'en'
  const variant = options.variant ?? `${theme}-${form}`
  for (const [what, value] of [
    ['locale', locale],
    ['variant', variant]
  ] as const) {
    if (!SegmentSchema.safeParse(value).success)
      throw new Error(`[flow] ${what} "${value}" is not a valid directory name`)
  }
  if (config.locales.length && !config.locales.includes(locale)) {
    throw new Error(`[flow] project locale "${locale}" is not in the config's locales [${config.locales.join(', ')}]`)
  }

  await claimFlowId(
    config.outputDir,
    testInfo.project.name,
    id,
    `${path.relative(config.root, testInfo.file)}:${testInfo.line} "${testInfo.title}"`
  )
  const outDir = path.join(config.outputDir, id, locale, variant)
  await fs.rm(outDir, { recursive: true, force: true })
  await fs.mkdir(outDir, { recursive: true })

  const captions = config.captions
  // The locale's catalog; the source locale's (if it has one) only translates the flow title.
  const catalog = captions ? readCatalog(captions.dir, locale) : {}
  const title = resolveFlowTitle({ id, testTitle: testInfo.title, titleKey: captions?.titleKey ?? null, catalog })
  const resolveCaption = createCaptionResolver({
    locale,
    sourceLocale: captions?.sourceLocale ?? locale,
    locales: config.locales,
    catalog: captions && locale !== captions.sourceLocale ? catalog : {},
    strict: isCI(),
    warn: message => {
      warn(`[flow] ${id} ${locale}: ${message}`)
    }
  })

  // What a frame's address bar stores; a strict display-host miss (or a
  // displayHosts function that throws) fails the flow, naming the config file.
  const addressOf = (url: string): { host: string | null; path: string } => {
    try {
      return frameAddress(url, {
        queryAllowlist: config.queryAllowlist,
        idPatterns: config.idPatterns,
        displayHosts: config.displayHosts,
        strictHosts: config.displayHostsStrict
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`[flow] ${id}: ${message} (config: ${config.file ?? 'none'})`, { cause: error })
    }
  }

  // Failure signals of every actor land here.
  const signals: Signal[] = []
  const pending: Promise<unknown>[] = []
  const expected: SignalExpectation[] = []
  const outages: ProviderOutage[] = []
  const plugins: SignalPlugin[] = []
  if (options.builtinSignals?.pageErrors !== false) plugins.push(pageErrorSignal())
  if (options.builtinSignals?.serverErrors !== false) {
    const origins = options.serverErrorOrigins ?? (deps.baseURL ? [deps.baseURL] : [])
    plugins.push(serverErrorSignal({ origins, ...(options.errorCode ? { errorCode: options.errorCode } : {}) }))
  }
  plugins.push(...(options.signals ?? []))
  const names = new Set<string>()
  for (const p of plugins) {
    if (names.has(p.name)) throw new Error(`[flow] two signal plugins are named "${p.name}"`)
    names.add(p.name)
  }
  // Each plugin keeps one context per actor page, for its `check`.
  const contextsByPlugin = new Map<string, SignalContext[]>()
  const wire = async (page: Page, actor: string): Promise<void> => {
    for (const plugin of plugins) {
      const ctx: SignalContext = {
        page,
        actor,
        report: s => {
          signals.push({ ...s, plugin: plugin.name, actor, subject: s.subject ?? s.message })
        },
        track: work => {
          pending.push(work.catch(() => undefined))
        }
      }
      await plugin.install(ctx)
      const list = contextsByPlugin.get(plugin.name) ?? []
      list.push(ctx)
      contextsByPlugin.set(plugin.name, list)
    }
  }

  const checkPlugins = async (): Promise<void> => {
    for (const plugin of plugins) {
      if (!plugin.check) continue
      for (const ctx of contextsByPlugin.get(plugin.name) ?? []) {
        if (!ctx.page.isClosed()) await plugin.check(ctx)
      }
    }
  }

  /** Throws on an unexpected signal; a declared outage (and nothing else) skips the flow. */
  const assertNoUnexpectedSignals = async (skipOnOutage = true): Promise<void> => {
    await checkPlugins()
    // Reading a response body can itself register more work; drain until quiet.
    while (pending.length) await Promise.all(pending.splice(0))
    const verdict = classifySignals(signals, { expected, outages })
    if (verdict.failures.length) {
      throw new Error(`[flow] ${id}: unexpected failure signal(s):\n  ${verdict.failures.join('\n  ')}`)
    }
    if (verdict.outage && skipOnOutage) {
      const reason = verdict.outage.reason
      log(options, `[flow] SKIPPED (provider unavailable): ${testInfo.title} [${testInfo.project.name}]: ${reason}`)
      testInfo.annotations.push({ type: OUTAGE_ANNOTATION, description: reason })
      testInfo.skip(true, `Provider unavailable: ${reason}`)
    }
  }

  const prepareCtx = (actor: string): PrepareContext => ({ actor, locale, variant, theme, form })
  await prepareActorPage(deps.page, options, prepareCtx('primary'))
  await wire(deps.page, 'primary')

  const viewport = deps.page.viewportSize() ?? { width: 1280, height: 800 }
  const entries: FlowEntry[] = []
  const fileByHash = new Map<string, string>()
  const a11yFrames: A11yFrameResult[] = []
  const a11yFailures: string[] = []
  const a11y = options.a11y && options.a11y.enabled !== false ? options.a11y : null
  const today = isoDay(new Date())
  const ext = frameExtension(options.image)
  let counter = 0
  let heroFile: string | null = null
  let nextLink: NextLink | null = null
  const actors: string[] = []
  const spawned: { context: BrowserContext; label: string }[] = []

  const createFlow = (page: Page, actorLabel: string | undefined): Flow => {
    let suppress = false
    // The cursor contract: no cursor until this actor's first pointer action
    // (a click, hover or typing click through the verbs, or a real press on
    // the page), never a placeholder position.
    let pointed = false
    const tag = `[flow${actorLabel ? `:${actorLabel}` : ''}]`
    const locate = (target: Target): Locator => (typeof target === 'string' ? page.locator(target) : target)
    const targetName = (target: Target): string => (typeof target === 'string' ? `\`${target}\`` : String(target))

    const readCursor = async (formSnap: boolean): Promise<Point | null> => {
      try {
        return await page.evaluate(
          ([snap, cursorKey, pathKey, pressedKey, used]: [boolean, string, string, string, boolean]) => {
            const w = window as unknown as Record<string, unknown>
            if (!used && w[pressedKey] !== true) return null
            if (snap) {
              // Typing frames put the cursor inside the focused field, not where the pointer last was.
              const ae = document.activeElement as HTMLElement | null
              if (ae && ae !== document.body && ae !== document.documentElement) {
                const role = ae.getAttribute('role')
                const formish =
                  ae.tagName === 'INPUT' ||
                  ae.tagName === 'TEXTAREA' ||
                  ae.isContentEditable ||
                  role === 'combobox' ||
                  role === 'textbox'
                if (formish) {
                  const r = ae.getBoundingClientRect()
                  const inside =
                    r.width > 0 &&
                    r.height > 0 &&
                    r.top >= 0 &&
                    r.left >= 0 &&
                    r.bottom <= innerHeight &&
                    r.right <= innerWidth
                  if (inside) return { x: Math.round(r.left + 14), y: Math.round(r.top + r.height / 2) }
                }
              }
            }
            const cursor = w[cursorKey] as { x: number; y: number } | null | undefined
            if (!cursor || w[pathKey] !== location.pathname) return null
            return { x: cursor.x, y: cursor.y }
          },
          [formSnap, CURSOR, CURSOR_PATH, CURSOR_PRESSED, pointed] as [boolean, string, string, string, boolean]
        )
      } catch {
        return null
      }
    }

    const resolveBoxes = async (
      refs: readonly HighlightRef[] | undefined,
      what: string
    ): Promise<(Highlight & { ref: HighlightRef })[] | undefined> => {
      if (!refs?.length) return undefined
      const out: (Highlight & { ref: HighlightRef })[] = []
      for (const ref of refs) {
        const label = resolveCaption(ref.label).text
        let box: { x: number; y: number; width: number; height: number } | null
        try {
          box = await locate(ref.target).boundingBox({ timeout: 5_000 })
        } catch (error) {
          const strictViolation = error instanceof Error && error.message.includes('strict mode violation')
          if (strictViolation)
            throw new Error(`${tag} ${what} "${label}": ${targetName(ref.target)} matches several elements`, {
              cause: error
            })
          box = null
        }
        if (!box) {
          const message = `${tag} ${what} "${label}": ${targetName(ref.target)} resolved to no visible box`
          if (!ref.optional) throw new Error(`${message} (mark it optional: true to allow that)`)
          warn(`${message}; left out`)
          continue
        }
        out.push({ label, x: box.x, y: box.y, w: box.width, h: box.height, ref })
      }
      return out.length ? out : undefined
    }

    const resolveHighlights = async (refs: readonly HighlightRef[] | undefined): Promise<Highlight[] | undefined> =>
      (await resolveBoxes(refs, 'highlight'))?.map(({ label, x, y, w, h }) => ({ label, x, y, w, h }))

    const resolveAnnotations = async (refs: readonly AnnotationRef[] | undefined): Promise<Annotation[] | undefined> =>
      (await resolveBoxes(refs, 'annotation'))?.map(({ label, x, y, w, h, ref }) => ({
        label,
        kind: (ref as AnnotationRef).kind ?? 'arrow',
        x,
        y,
        w,
        h
      }))

    const settle = async (): Promise<void> => {
      await settleAnimations(page, options.settleMs ?? 150)
      const timeout = options.animationTimeoutMs ?? 2000
      if (!(await waitForAnimations(page, timeout)))
        log(options, `${tag} animations still running after ${timeout} ms; capturing anyway`)
      if (options.settle) await options.settle(page)
    }

    const captureFrame = async (
      mode: CaptureMode,
      caption: ResolvedCaption,
      opts: {
        highlights?: HighlightRef[] | undefined
        annotations?: AnnotationRef[] | undefined
        cursor?: Point | null
        formSnap?: boolean
        hero?: boolean | undefined
        addressBar?: string | undefined
        mask?: Target[] | undefined
      } = {}
    ): Promise<void> => {
      if (suppress) {
        suppress = false
        return
      }
      await settle()
      await assertNoUnexpectedSignals()
      const cursor = opts.cursor !== undefined ? opts.cursor : await readCursor(opts.formSnap ?? false)
      const address = opts.addressBar !== undefined ? { host: null, path: opts.addressBar } : addressOf(page.url())
      const shotPath = address.path
      const where = { path: shotPath, ...(address.host ? { host: address.host } : {}) }
      const highlights = mode === 'outcome' ? await resolveHighlights(opts.highlights) : undefined
      const annotations = mode === 'narration' ? undefined : await resolveAnnotations(opts.annotations)
      const mask = [
        page.locator(`[${MASK_ATTRIBUTE}]`),
        ...(options.mask ?? []).map(s => page.locator(s)),
        ...(opts.mask ?? []).map(locate)
      ]
      const png = await page.screenshot({
        fullPage: false,
        mask,
        ...(options.maskColor ? { maskColor: options.maskColor } : {})
      })
      const encoded = await encodeFrame(png, options.image)
      const hash = crypto.createHash('sha256').update(encoded).digest('hex')
      let file = fileByHash.get(hash)
      if (!file) {
        counter += 1
        file = `${String(counter).padStart(2, '0')}.${ext}`
        await fs.writeFile(path.join(outDir, file), encoded)
        fileByHash.set(hash, file)
      } else {
        log(options, `${tag} "${caption.text}" reuses ${file} (no visual change since the last frame)`)
      }
      const actor = actorLabel ? { actor: actorLabel } : {}
      if (mode === 'narration') {
        entries.push({
          kind: 'narration',
          text: caption.text,
          ...(caption.key ? { textKey: caption.key } : {}),
          file,
          cursor,
          ...where,
          ...actor
        })
      } else if (mode === 'approach') {
        entries.push({
          kind: 'approach',
          caption: caption.text,
          ...(caption.key ? { captionKey: caption.key } : {}),
          file,
          cursor,
          ...where,
          ...(annotations ? { annotations } : {}),
          ...actor
        })
      } else {
        const isHero = opts.hero === true && heroFile === null
        if (isHero) heroFile = file
        entries.push({
          kind: 'outcome',
          caption: caption.text,
          ...(caption.key ? { captionKey: caption.key } : {}),
          file,
          cursor,
          ...where,
          ...(highlights ? { highlights } : {}),
          ...(annotations ? { annotations } : {}),
          ...(isHero ? { hero: true as const } : {}),
          ...actor
        })
        if (a11y) {
          const violations = await runAxe(page, a11y)
          a11yFrames.push({ file, caption: caption.text, violations })
          const verdict = applyAllowlist(violations, a11y.allowlist ?? [], id, today)
          a11yFailures.push(...describeA11yFailures(verdict, `${file} "${caption.text}"`))
        }
      }
    }

    const flow: Flow = {
      info: { id, title: testInfo.title, locale, variant, theme, form, actor: actorLabel ?? 'primary' },
      step: async (caption, action, opts?: ShotOpts) => {
        const text = resolveCaption(caption)
        await action()
        await captureFrame('outcome', text, { ...opts, formSnap: true })
      },
      shot: async (caption, opts?: ShotOpts) => {
        await captureFrame('outcome', resolveCaption(caption), { ...opts, formSnap: true })
      },
      click: async (caption, target, opts) => {
        const approach = resolveCaption(caption)
        const outcome = opts.chain ? null : resolveCaption(opts.result)
        const locator = locate(target)
        await locator.scrollIntoViewIfNeeded().catch(() => undefined)
        let cursor: Point | null = null
        if (opts.force) {
          await captureFrame('approach', approach, { cursor: null, annotations: opts.annotations, mask: opts.mask })
          await locator.evaluate((el: HTMLElement) => {
            el.click()
          })
        } else {
          await locator.hover()
          pointed = true
          cursor = await readCursor(false)
          await captureFrame('approach', approach, { cursor, annotations: opts.annotations, mask: opts.mask })
          await locator.click()
        }
        if (opts.after) await opts.after()
        if (opts.chain || !outcome) return
        await captureFrame('outcome', outcome, {
          cursor,
          highlights: opts.highlights,
          hero: opts.hero,
          mask: opts.mask
        })
      },
      type: async (caption, target, text, opts) => {
        const approach = resolveCaption(caption)
        const outcome = resolveCaption(opts.result)
        const locator = locate(target)
        await locator.scrollIntoViewIfNeeded().catch(() => undefined)
        let cursor: Point | null = null
        if (opts.force) {
          // Focus and put the caret at the end, so the typed text appends.
          await locator.evaluate((el: HTMLElement) => {
            el.focus()
            if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
              const end = el.value.length
              try {
                el.setSelectionRange(end, end)
              } catch {
                // input types without a selection (email, number) keep the caret where focus put it
              }
            }
          })
          await captureFrame('approach', approach, { cursor: null, annotations: opts.annotations, mask: opts.mask })
        } else {
          await locator.click()
          pointed = true
          cursor = await readCursor(true)
          await captureFrame('approach', approach, { cursor, annotations: opts.annotations, mask: opts.mask })
        }
        await locator.pressSequentially(text)
        if (opts.after) await opts.after()
        await captureFrame('outcome', outcome, {
          cursor,
          highlights: opts.highlights,
          hero: opts.hero,
          mask: opts.mask
        })
      },
      hover: async (caption, target, opts) => {
        const text = resolveCaption(caption)
        const locator = locate(target)
        await locator.scrollIntoViewIfNeeded().catch(() => undefined)
        if (!opts?.force) {
          await locator.hover()
          pointed = true
        }
        await captureFrame('approach', text, {
          annotations: opts?.annotations,
          mask: opts?.mask,
          ...(opts?.force ? { cursor: null } : { formSnap: false })
        })
      },
      narrate: async text => {
        await captureFrame('narration', resolveCaption(text), { cursor: null })
      },
      heading: async (text, level = 2) => {
        const resolved = resolveCaption(text)
        entries.push({
          kind: 'chapter',
          text: resolved.text,
          ...(resolved.key ? { textKey: resolved.key } : {}),
          level
        })
        await Promise.resolve()
      },
      skipNext: () => {
        suppress = true
      },
      next: link => {
        const why = resolveCaption(link.why)
        nextLink = { slug: link.slug, why: why.text, ...(why.key ? { whyKey: why.key } : {}) }
      },
      expectSignal: (name, match) => {
        if (!names.has(name))
          throw new Error(`[flow] expectSignal: no signal plugin named "${name}" (known: ${[...names].join(', ')})`)
        expected.push(match === undefined ? { plugin: name } : { plugin: name, match })
      },
      allowProviderOutage: outage => {
        outages.push(outage)
      },
      spawn: async (label, contextOptions: BrowserContextOptions = {}): Promise<SpawnedActor> => {
        if (!label || label === 'primary' || actors.includes(label))
          throw new Error(`[flow.spawn] actor label "${label}" is empty, reserved or taken`)
        const context = await deps.browser.newContext({
          viewport,
          colorScheme: theme,
          isMobile: deps.isMobile,
          hasTouch: deps.hasTouch,
          ...(deps.baseURL ? { baseURL: deps.baseURL } : {}),
          ...(deps.locale ? { locale: deps.locale } : {}),
          ...(deps.deviceScaleFactor ? { deviceScaleFactor: deps.deviceScaleFactor } : {}),
          ...contextOptions
        })
        spawned.push({ context, label })
        actors.push(label)
        const newPage = await context.newPage()
        await prepareActorPage(newPage, options, prepareCtx(label))
        await wire(newPage, label)
        return { flow: createFlow(newPage, label), page: newPage, context }
      }
    }
    return flow
  }

  const flow = createFlow(deps.page, undefined)
  const startedAt = Date.now()
  try {
    await use(flow)
  } finally {
    for (const { context, label } of spawned.reverse()) {
      await context.close().catch((error: unknown) => {
        warn(
          `[flow.spawn:${label}] closing the context failed: ${error instanceof Error ? error.message : String(error)}`
        )
      })
    }
  }

  const durationMs = Date.now() - startedAt
  const frames = entries.filter(e => e.kind !== 'chapter').length
  const timing = `${id} ${locale}/${variant}: ${(durationMs / 1000).toFixed(1)}s (${frames} frames)`
  testInfo.annotations.push({ type: TIMING_ANNOTATION, description: timing })
  log(options, `[flow:timing] ${timing}`)

  // Assigned inside the verbs' closures, which control-flow analysis cannot see.
  const finalNext = nextLink as NextLink | null
  const manifest: Manifest = ManifestSchema.parse({
    version: 3,
    generator: GENERATOR,
    title: title.title,
    ...(title.titleKey ? { titleKey: title.titleKey } : {}),
    slug: id,
    ...(config.suite ? { suite: config.suite } : {}),
    locale,
    variant,
    theme,
    form,
    ...(deps.hasTouch ? { touch: true } : {}),
    viewport: { w: viewport.width, h: viewport.height },
    ...(actors.length ? { actors } : {}),
    entries,
    ...(finalNext ? { next: finalNext } : {})
  })
  await fs.writeFile(path.join(outDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`)

  if (a11y) {
    const report = { version: 1, tags: a11y.tags ?? null, frames: a11yFrames, failures: a11yFailures }
    const body = `${JSON.stringify(report, null, 2)}\n`
    await fs.writeFile(path.join(outDir, A11Y_FILE), body)
    await testInfo.attach(A11Y_FILE, { body, contentType: 'application/json' })
  }

  if (testInfo.status === 'passed') {
    // Signals that arrived after the last capture still fail the flow; a
    // thrown assertion would already carry the more useful message. Checked
    // also for a test marked `test.fail()`, whose expected failure may be one.
    await assertNoUnexpectedSignals(false)
    if (a11y && (a11y.mode ?? 'fail') === 'fail' && a11yFailures.length) {
      throw new Error(`[flow] ${id}: accessibility violation(s):\n  ${a11yFailures.join('\n  ')}`)
    }
    // A skipped or expected-to-fail test stopped part-way: its frames must never replace published ones.
    if (testInfo.expectedStatus === 'passed') {
      await fs.writeFile(path.join(outDir, PASSED_SENTINEL), `${JSON.stringify({ retry: testInfo.retry })}\n`)
    }
  }
  const outage = testInfo.annotations.find(a => a.type === OUTAGE_ANNOTATION)
  if (outage && testInfo.status === 'skipped') {
    await fs.writeFile(path.join(outDir, PROVIDER_OUTAGE_MARKER), outage.description ?? '')
  }
}

export type { Caption }
