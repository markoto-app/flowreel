# flowreel

Playwright flows that double as step-by-step documentation.

> **Status: pre-release.** The API is unstable and will change before 1.0. Not
> on npm yet; see [Install](#install).

A flow is a Playwright test that also records a slideshow: every action
captures an _approach_ frame (the cursor on what you are about to click, with
an imperative caption) and an _outcome_ frame (what changed, with a
declarative caption). The test still asserts the feature works; the frames,
captions and a manifest become a docs widget. A flow only publishes when its
test passed, so the docs never show a broken screen.

flowreel was extracted from [markoto](https://github.com/markoto-app/markoto)'s
docs pipeline and generalised: nothing in it is specific to one app or
framework.

**No telemetry, ever.** flowreel sends nothing anywhere and makes no network
calls of its own.

## Install

Until the first npm release, install the tarball attached to a
[GitHub pre-release](https://github.com/markoto-app/flowreel/releases):

```bash
npm install --save-dev https://github.com/markoto-app/flowreel/releases/download/v0.1.0-next.2/flowreel-0.1.0-next.2.tgz
# or: bun add -d <same URL>
```

Peer dependency: `@playwright/test` `>=1.55 <2`. Optional:
`@axe-core/playwright` (accessibility check), `vue` (player), `vitepress`
(VitePress integration). Node `>=22.14`; Bun works
as installer and to run the CLI. Recording is tested in Chromium.

## Quick start

`flowreel.config.ts` (shared by recorder and publisher; every key optional):

```ts
import { defineConfig } from 'flowreel'

export default defineConfig({
  outputDir: 'flowreel-output', // raw frames of a run, never committed (default)
  locales: ['de', 'fr'], // several locales: captions must be keys
  captions: { dir: 'e2e/captions', sourceLocale: 'de' }, // e2e/captions/fr.json
  queryAllowlist: ['tab'], // query parameters the address bar may show (default none)
  idPatterns: [{ pattern: /\/w\/[a-z0-9]{8}/g, replacement: '/w/<id>' }], // applied to the stored path
  displayHosts: { '127.0.0.1:3000': 'app.example.com' }, // address-bar host per recorded host
  displayHostsStrict: true, // an unmapped host fails the recording (default false: shown as recorded)
  docs: { dir: 'docs', routePrefix: '/' }, // where pages embed flows
  publish: { dir: 'docs/public/flows' }
  // suite: 'console', // only when several suites publish into one directory (see the publisher)
})
```

The recorder, `flowreel publish` and `flowreel check` all load this file;
publish and check run without your test servers' environment, so compute
nothing at load time that needs it (see `displayHosts` below).

`playwright.config.ts`: one project per locale × variant.

```ts
import { defineConfig } from '@playwright/test'
import { flowProjects, type FlowProjectOptions } from 'flowreel/playwright'

export default defineConfig<FlowProjectOptions>({
  testDir: 'e2e/flows',
  use: { baseURL: 'http://127.0.0.1:3000' },
  projects: flowProjects({
    locales: ['de', 'fr'],
    // default: light/dark × desktop (1280×800) / mobile (390×720, touch), 1x
    variants: [
      { theme: 'light', form: 'desktop' },
      { theme: 'light', form: 'mobile' }
    ],
    browserLocale: { de: 'de-CH', fr: 'fr-CH' }, // use.locale per locale (default: the locale itself)
    reducedMotion: 'reduce', // use.reducedMotion of every project (optional)
    use: {
      timezoneId: 'Europe/Zurich',
      flowOptions: { colorMode: { storageKey: 'nuxt-color-mode' }, hideSelectors: ['#nuxt-devtools-container'] }
    },
    // per-locale `use`, over the shared one; its flowOptions.signals are appended
    perLocale: locale => ({ flowOptions: { signals: [errorToastFor(locale)] } }) // a plugin of yours
  })
})
```

`locales` may be a readonly tuple (`LOCALES = ['de', 'fr'] as const`); the
`browserLocale` map and the `browserLocale`/`perLocale` functions are then
typed with its locales (`'de' | 'fr'`).

Each project is named `<locale>-<variant>` and records with its own browser
locale (`navigator.language`, `Accept-Language`). Precedence, lowest first:
`browserLocale` and `reducedMotion`, `use`, `perLocale(locale)`, then what the
variant sets (viewport, scale, touch, colour scheme). Viewports are defaults:
`viewports: { desktop: { width, height } }` overrides them.

A fixture file, if you have your own `test` (otherwise import `test` from
`flowreel/playwright`, or `mergeTests(appTest, test)`):

```ts
import { test as appTest } from './app-fixtures'
import { withFlow } from 'flowreel/playwright'

export const test = withFlow(appTest, { localStorage: { 'tour-seen': '1' } })
export const expect = test.expect
```

A flow:

```ts
import { c } from 'flowreel/playwright'
import { test, expect } from './fixture'

test('Publish a widget', async ({ flow, page }) => {
  await page.goto('/widgets')
  await flow.heading(c('widget.heading', 'Ein Widget veröffentlichen'))
  await flow.click(c('widget.open', 'Auf «Neu» klicken'), page.getByRole('button', { name: 'Neu' }), {
    result: c('widget.opened', 'Der Editor öffnet sich.'),
    highlights: [{ label: c('widget.preview', 'Vorschau'), target: '[data-test=preview]' }]
  })
  await flow.type(c('widget.name', 'Namen eingeben'), '#name', 'Hundesteuer', {
    result: c('widget.named', 'Der Name steht.')
  })
  await flow.shot(c('widget.done', 'Fertig.'), { hero: true })
  flow.next({ slug: 'curate-your-pages', why: c('widget.next', 'Seiten kuratieren.') })
})
```

Run the tests, then publish:

```bash
npx playwright test
npx flowreel publish       # copies passed variants into publish.dir
npx flowreel check         # embeds, "Try next" links, missing translations
npx flowreel skipped       # flows skipped for a provider outage
```

## The recorder (`flowreel/playwright`)

### Verbs

| Verb                                    | Frames                   | Notes                                                                                   |
| --------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| `step(caption, action, opts?)`          | outcome                  | runs `action`, then captures                                                            |
| `shot(caption, opts?)`                  | outcome                  | `hero`, `highlights`, `annotations`, `addressBar`, `mask`                               |
| `click(caption, target, opts)`          | approach + outcome       | `opts` needs `result` or `chain: true` (a bare click is a type error); `after`, `force` |
| `type(caption, target, text, opts)`     | approach + outcome       | types key by key                                                                        |
| `hover(caption, target, opts?)`         | approach                 |                                                                                         |
| `narrate(text)` / `heading(text, 2\|3)` | narration / chapter card |                                                                                         |
| `skipNext()`                            |                          | drops this actor's next capture                                                         |
| `next({ slug, why })`                   |                          | "Try next" card; `check` verifies the target                                            |
| `spawn(label, contextOptions?)`         | frames stamped `actor`   | returns `{ flow, page, context }`; accepts e.g. `storageState`                          |
| `expectSignal(name, match?)`            |                          | declares a failure signal the flow provokes on purpose                                  |
| `allowProviderOutage(outage)`           |                          | a declared live-provider outage skips instead of failing                                |

Targets are CSS selectors or Playwright locators. A highlight or annotation
target that is not visible, or matches several elements, fails the flow; pass
`optional: true` on that one callout to allow a missing target.

### Identity and output

The flow id is the slug of the test title (`Publish a widget` →
`publish-a-widget`), unless the test declares one:
`test('…', { annotation: { type: 'flow', description: 'publish-a-widget' } }, …)`.
Two tests with the same id in one project fail the second.

```
flowreel-output/<id>/<locale>/<variant>/01.webp … manifest.json .passed [a11y.json]
```

The variant directory is emptied when a test (or a retry) starts. `.passed`
is written only when the test passed as expected and no unexpected failure
signal arrived; with retries it records the attempt, and the publisher lists
flows that passed only on a retry as flaky. Frames are viewport screenshots,
lossless WebP by default (`image: { format, lossless, quality, effort }`),
deduplicated per variant.

### Per-project options (`use: { flowOptions }` or `withFlow(test, defaults)`)

`locale`, `variant`, `theme`, `form`, `colorMode: { storageKey, value? }`,
`hideSelectors`, `localStorage`, `initScripts`, `preparePage(page, ctx)`,
`settleMs`, `animationTimeoutMs`, `settle(page)`, `signals`, `builtinSignals`,
`serverErrorOrigins` (default: the baseURL), `errorCode(body)`, `mask`,
`maskColor`, `image`, `a11y`, `quiet`, `config`. A project's `flowOptions`
override the `withFlow` defaults key by key.

Before every capture (and so before every axe run) the recorder settles: a
fixed delay (`settleMs`, default 150, lets a transition start), then it waits
until no finite CSS animation or transition runs in any frame of the page, at
most `animationTimeoutMs` (default 2000; 0 turns it off; endless animations
such as spinners are not waited for), then your `settle(page)` hook.

### What a frame records

- **Cursor**: `null` until the actor's first pointer action (a `click`,
  `hover` or `type` through the verbs, or a real press on the page); after
  that the last pointer position, or the focused field on typing frames.
  Never a placeholder position: browsers send synthetic mouse moves at 0,0
  before anything pointed, and those do not count.
- **Address bar**: `path` is the page path with only allow-listed query
  parameters, after `idPatterns` (`/a/<id>`, not the run's random id); `host`
  is the page's host after `displayHosts` (a map by `host:port` or hostname,
  or a function; null hides it; unmapped hosts show as recorded, or fail the
  recording with `displayHostsStrict: true`; a function that throws fails it
  too). A spawned actor on another origin gets its own host.
  `shot(…, { addressBar })` replaces the path and shows no host.

  When the recorded hosts come from the environment (test servers on
  ephemeral ports), use a function that reads the environment when called:
  `publish` and `check` load the same config without that environment, and a
  map built at load time would see the variables unset.

  ```ts
  displayHosts: host => ({ [new URL(process.env.APP_URL ?? 'http://unset').host]: 'app.example.com' })[host],
  displayHostsStrict: true
  ```

### Failure signals

A flow fails on any failure signal it did not declare. Two plugins are on by
default: `page-error` (uncaught exceptions) and `server-error` (5xx from the
watched origins). Anything app-specific is a plugin you register:

```ts
import { defineSignal } from 'flowreel/playwright'

export const errorToast = defineSignal({
  name: 'error-toast',
  install: async ({ page, report }) => {
    await page.exposeBinding('__reportErrorToast', (_src, title: string) => report({ message: title }))
  }
  // or check: async ({ page, report }) => { … } runs before every capture and at teardown
})
// flowOptions: { signals: [errorToast] }; in a flow: flow.expectSignal('error-toast', /Wrong password/)
```

`flow.expectSignal(name, match?)` declares reports of plugin `name` that
`match` accepts; without `match`, every report of it. The matching rule:

| `match`                          | accepts a signal when                                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| RegExp                           | it matches `signal.subject`                                                                                            |
| `{ subject?, method?, status? }` | every given field matches (`subject`: RegExp or exact string; `method` case-insensitive; `status`: a number or a list) |
| `(signal) => boolean`            | the function says so                                                                                                   |

The subject of `server-error` is the request path without origin and query
(`/api/save`); its signals also carry `method`, `status`, `path` and `code`.
The subject of `page-error` is the error message; a plugin's subject is what
it reports as `subject` (default: its `message`). So
`flow.expectSignal('server-error', { subject: '/api/save', method: 'POST', status: 500 })`
expects only that request's failure.

`allowProviderOutage({ path, codes, tolerate?, reason })`: a 502/503/504 on
`path` carrying one of `codes` (read by `errorCode`, default `{ data: { code } }`
or `{ code }`) ends the flow skipped; its published frames stay.

### Captions

A single-locale suite may write plain strings. With several `locales`, write
`c(key, sourceText, params?)`; other locales come from
`<captions.dir>/<locale>.json` (flat, `{name}` interpolation). A missing
translation uses the source text and warns; under `CI` it fails the flow.

A flow's title (the manifest `title`, which players use as their accessible
name) is the test title, unless the locale's catalog holds the flow's title
key, `title.<flow id>` by default (`captions.titleKey: 'docs.{id}.title'`
changes the template, `false` turns it off). The source locale's catalog is
consulted too, so a suite whose test titles are in English but whose source
language is German can add a `de.json` holding only titles. A translated
title is recorded with its key (`titleKey`), and `check` then wants it in
every other locale; untranslated titles never warn.

### Accessibility (opt-in)

`flowOptions: { a11y: { tags?, include?, exclude?, mode?: 'fail' | 'report', allowlist?, snippets? } }`
runs axe (`@axe-core/playwright`) on every outcome frame. Default tags
`wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`. An unlisted violation fails the
flow; allowlist entries `{ rule, target?, flow?, reason, expires: 'YYYY-MM-DD' }`
stop counting after their expiry date. Results go to `a11y.json` and a test
attachment, without HTML snippets unless `snippets: true`.

### Privacy of recorded screens

Record fixture data only. Elements with `data-flowreel-mask` and the `mask`
selectors are painted over in every frame. The address bar shows the path
plus only allow-listed query parameters.

## The publisher (`flowreel publish`)

Makes `publish.dir` mirror the latest green run: passed variants are copied,
a failed variant keeps its last good output, flows and variants nothing
records any more are removed (only the suite's own, see below), and each flow gets an `index.json` listing its
variants. With `docs` configured only embedded flows are published (`--all`
for every flow); built-in embed syntaxes are `::flow{id="…"}`, `<Flow id="…">`
and `<FlowPlayer id="…">`, plus `docs.patterns`. `--git-friendly` keeps a
published frame unless it changed visibly (markoto's pixel rule) and a
manifest unless it changed beyond `idPatterns`, for frames committed to git.

Frames are compared by content hash first: a byte-identical frame is left
alone and counted as _unchanged_ (a republish of the same run rewrites
nothing); the summary counts unchanged, kept (git-friendly: new bytes that
look the same), replaced, added and removed frames separately.

Output: a Markdown summary (also appended to `$GITHUB_STEP_SUMMARY`),
`--summary FILE`, `--json FILE`, and GitHub annotations under Actions. Exit
codes: 0 ok; 1 when no variant passed, an embedded flow has no output at all,
a passed variant's manifest is invalid, or a flow id is published by another
suite; 2 usage or configuration error.

### Several suites, one published directory

Two suites (say the console and the public site, each with its own Playwright
and flowreel config) can publish into one directory and one docs site. Give
each config a `suite` name; its manifests and each flow's `index.json` carry
it, and that suite's `publish` replaces and removes only flows it published.
A flow id another suite already published is reported as a conflict and left
alone. Suites may share the raw `outputDir` too (each publishes only its own
recordings), but separate ones are simpler.

Run both in one call, so embeds and "Try next" links are checked against all
suites together:

```bash
npx flowreel publish --config console/flowreel.config.ts --config site/flowreel.config.ts
npx flowreel check   --config console/flowreel.config.ts --config site/flowreel.config.ts
```

Published one at a time, a suite's `publish` reports an embed of a suite not
published yet as missing, and a single-config `check` reports the other
suite's embeds as unrecorded. `publish(configs)` and `check(configs)` take a
list in the API too.

The manifest format is `schema/manifest.schema.json` (generated from the zod
schema; also exported as `flowreel/manifest.schema.json`) and the index
`schema/index.schema.json`. Players fetch `<base>/<id>/index.json` and
`<base>/<id>/<locale>/<variant>/manifest.json`.

## The player (`flowreel/vue`, `flowreel/vitepress`, `flowreel/player`)

`<FlowPlayer>` is a plain Vue 3 component (no Nuxt, no Tailwind), shipped as
compiled JavaScript, light DOM, themed through `--flowreel-*` custom
properties (`import 'flowreel/vue/style.css'`; override `--flowreel-bg`,
`--flowreel-fg`, `--flowreel-muted`, `--flowreel-border`, `--flowreel-bar`,
`--flowreel-accent`, `--flowreel-highlight`, `--flowreel-focus`,
`--flowreel-radius`, `--flowreel-font`).

```ts
import { FlowPlayer } from 'flowreel/vue'
// <FlowPlayer id="publish-a-widget" base="/flows" locale="de-CH"
//             :link-resolver="(slug, locale) => routes[locale]?.[slug] ?? null" />
```

Props: `id`, `base` (default `/flows`), `locale` (the reader's, e.g. `de-CH`),
`fallbackLocale`, `theme` (default: `prefers-color-scheme`), `form` (explicit
`desktop` or `mobile`; default: from the reader's viewport, desktop from
`formBreakpoint` up), `formBreakpoint` (CSS px, default 640), `host` (address-bar
host for frames that recorded none), `strings`, `linkResolver(slug, locale)`,
`syncUrl` (`?slide-<id>=N`, off by default), `lazy` (fetch when scrolled into
view, default on), `autoplay` (ms per step; 0 = no autoplay, the default; never
starts by itself, never under `prefers-reduced-motion`), `title` (the
player's accessible name and the placeholder's title; when unset, the
manifest's title, which is the flow title in the frames' locale, else the
flow id), `fetchJson`.

It fetches `index.json`, picks the locale (an exact match, else the primary
language subtag, so `de-CH` finds frames published as `de`, else the fallback
locale) and the variant (exact; other theme; other form factor; both), then
the manifest, and refuses unknown manifest versions with a placeholder (also
shown when no frames were published; a default slot replaces its text). The
form is decided by `matchMedia` after mounting and follows viewport changes;
a server render never touches `window`. Each frame's address bar shows the
host it recorded.

Enlarging: a button over every frame (click, or Enter/Space once focused)
opens it at its natural size, scaled down to fit the viewport in both
dimensions with the header and address bar visible (aspect ratio kept, never
scaled up; refitted on resize; `fitFrame` in `flowreel/player`), in a modal
`<dialog>` labelled by the step's caption. The page behind does not scroll
while it is open. Focus moves to its close
button and stays inside; Escape, the close button or a click on the backdrop
close it and return focus to the frame. The button is absolutely placed, so
nothing shifts.

Keyboard and screen readers: a labelled focusable region; ← → between steps,
Home/End, Space plays and pauses when autoplay is offered; the caption is a
polite live region announcing "Step n of N"; frames are decorative because the
caption carries the meaning; "Show all steps as a list" renders every step as
an image described by its caption, readable without the slideshow and
printable. Built-in strings: de, de-CH and de-LI ("ss" for "ß"), fr, it, en,
looked up by the exact locale, then its language (`de-AT` → `de`), else
English; overridable per key (`previous`, `next`, `play`, `pause`, `slideOf`,
`showList`, `showSlides`, `tryNext`, `loading`, `unavailable`, `slide`,
`player`, `enlarge`, `close`, `captioned`). `captioned` joins a label and a
text (`'{label}: {text}'`, French `'{label}\u202F: {text}'` with a narrow
no-break space before the colon): the caption's screen-reader prefix, the
enlarged frame's title and the enlarge button's label.

VitePress (`.vitepress/theme/index.ts`):

```ts
import DefaultTheme from 'vitepress/theme'
import { useData } from 'vitepress'
import { enhanceAppWithFlowPlayer } from 'flowreel/vitepress'
import 'flowreel/vue/style.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    enhanceAppWithFlowPlayer(app, {
      useData, // required: VitePress's own, from the theme
      base: '/flows',
      fallbackLocale: 'de',
      routes: (slug, locale) => (locale.startsWith('fr') ? `/fr/guide/${slug}` : `/guide/${slug}`)
    })
  }
}
```

Then `<FlowPlayer id="publish-a-widget" />` in any page; the page language
(`lang`, e.g. `de-CH`, matched to frames published as `de`; the built-in
strings use it whole, so a `de-CH` page reads "Schliessen"), the page title
(the player's accessible name and placeholder title) and VitePress's dark
mode are passed in. `<FlowPlayer id="…" title="…" />` overrides the title for
one embed. Options: `useData`, `base`, `host`, `fallbackLocale`,
`formBreakpoint`, `routes` (a map, or a function of the flow id and the page's
`lang`), `strings` (per locale, matched to the page's `lang` exactly, then by
language; or for all), `title` (`'page'`, the default, or `'flow'` for the
manifest's localised flow title), `name`.

The theme passes `useData` in, so `flowreel/vitepress` imports nothing from
`vitepress` and the server build loads it from `node_modules` as is: no
`vite.ssr.noExternal` entry is needed (the packed-tarball smoke builds a
VitePress site without one). `flowreel/player` holds the
framework-free logic (variant resolution, loading, geometry, strings) for
other renderers.

## Roadmap

Not in this pre-release yet, in order:

1. `flowreel/nuxt` (component registration, `useColorMode`, `@nuxtjs/i18n`,
   `NuxtLink`; Nuxt Content MDC name `flow`).
2. A server-rendered first frame (static `<img>` for no-JS readers and SEO),
   a custom element on top of `flowreel/player`, an `examples/vitepress` site
   in CI.
3. `publish --compare` summary of changed frames for pull requests, a static
   review gallery, the landing-page strip, touch tap points on mobile variants.

## Licence

Apache-2.0, copyright LatentSpace Labs GmbH. See [LICENSE](LICENSE) and
[NOTICE](NOTICE).
