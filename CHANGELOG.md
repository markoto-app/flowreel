# Changelog

All notable changes are listed here ([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)).
flowreel follows semantic versioning; while `0.x`, a minor version may break
the API. The manifest schema has its own version (currently 3).

## [Unreleased]

## [0.1.0-next.1] - 2026-12-06

Fixes the defects the first adopter reported. The manifest stays schema
version 3 (new fields are optional; players of 0.1.0-next.0 still read new
manifests), but several options and defaults change.

### Breaking

- **`flowreel/vitepress` needs `useData`.** `enhanceAppWithFlowPlayer(app, { useData, … })`
  and `createVitePressFlowPlayer({ useData, … })` take VitePress's `useData`
  from the theme and throw without it. The module no longer imports
  `vitepress`, so a site needs no `vite.ssr.noExternal: ['flowreel']`.
- **`flowProjects` sets the browser locale.** Every project gets
  `use.locale` (default: the suite locale itself, e.g. `de`; map it with
  `browserLocale`). Before, the browser kept Playwright's default (`en-US`).
  An explicit `use.locale` still wins.
- **The address bar is per frame.** Frames store the recorded `host` (after
  the new `displayHosts` mapping). The player's `host` prop (and the VitePress
  `host` option) is now only the fallback for frames without one, so an
  unmapped test host (`127.0.0.1:4173`) shows unless you map it.
- **Stored paths are normalised.** `idPatterns` now also apply to the path a
  frame stores and the player shows (`/a/<id>`), not only to the git-friendly
  comparison.
- **The player picks the form factor from the viewport** (`matchMedia`,
  `formBreakpoint`, default 640 px), not from its own width; `form` still wins.
- **The settle waits for animations.** Before each capture the recorder now
  also waits (up to `animationTimeoutMs`, default 2000 ms) for running finite
  CSS animations and transitions; flows with long transitions take longer and
  their frames change once (they now show the end state).
- **Cursor contract.** `cursor` is `null` until the actor's first pointer
  action; first frames that recorded `{ x: 0, y: 0 }` (a synthetic browser
  move) now record `null`.
- **Publish and check with suites.** `publish` replaces and removes only flows
  of its own suite (`index.json` `suite`); a config without `suite` owns flows
  whose index names none (the behaviour of one suite per directory is
  unchanged). `PublishResult` gains `conflicts`; a conflict exits 1.
- **`linkResolver(slug, locale)`** receives the reader's locale as a second
  argument (and the VitePress `routes` function too); one-argument resolvers
  keep working.

### Added

- Config: `suite`, `displayHosts`. CLI: `--config` may be given once per
  suite for `publish`, `check` and `skipped`; `publish(configs)` and
  `check(configs)` take lists.
- `flowProjects`: `browserLocale`, `perLocale(locale)` (per-locale `use`,
  signals appended), `reducedMotion`.
- Recorder: `animationTimeoutMs`, `waits.waitForAnimations(page, ms)`.
- Signals: `expectSignal(name, { subject, method, status })`, `matchesSignal`,
  `method` on `server-error` signals; the matching rule is documented on the
  types and in the README.
- Manifest: optional `host` per frame and `suite`; flow index: optional
  `suite`.
- Player: `resolveLocale` (exact, primary subtag, sibling region),
  `formForViewport`, `formBreakpoint` prop, an enlarge button on every frame
  opening an accessible modal dialog (strings `enlarge`, `close`).
- The packed-tarball smoke loads `flowreel/vitepress` in plain Node and, with
  `SMOKE_VITEPRESS`, builds a VitePress site without `ssr.noExternal`.

### Migrating

1. VitePress theme: `import { useData } from 'vitepress'` and pass it:
   `enhanceAppWithFlowPlayer(app, { useData, … })`. Delete
   `vite: { ssr: { noExternal: ['flowreel'] } }` from the VitePress config.
2. Playwright config: replace a per-locale `flowProjects` loop with one call
   using `browserLocale`, `perLocale` (timezone, locale-specific signals) and
   `reducedMotion`. Projects keep their names.
3. flowreel config: map test hosts to what readers should see with
   `displayHosts` (by `host:port` or hostname), and drop per-flow host logic
   in the docs; keep a player `host` only as a fallback.
4. Several suites sharing one published directory: give each config a
   `suite`; they may then use their own `outputDir`. Publish and check them in
   one call (`--config a --config b`). The first publish after adding `suite`
   finds the old suite-less flows owned by no suite and reports each as a
   conflict: delete the published directory once (it is rebuilt from the raw
   output) so every flow gets its suite.
5. Players wrapped to strip a regional locale (`de-CH` → `de`) or to choose
   the form factor from the screen can pass the page locale and let the
   player decide (`formBreakpoint` for your layout's breakpoint).
6. Replace a custom `settle` hook that waited for `document.getAnimations()`
   with the built-in wait (or keep it; the hook still runs after it).
7. Re-record and republish: manifests gain `host`, paths change to their
   normalised form, first-frame cursors may become `null`.

## [0.1.0-next.0]

### Added

- Recorder (`flowreel/playwright`): `withFlow`, `test`, `flowProjects`, the
  verbs `step`, `shot`, `click`, `type`, `hover`, `narrate`, `heading`,
  `skipNext`, `next`, `spawn`, `expectSignal`, `allowProviderOutage`.
- Failure-signal plugins with two built-ins (uncaught page errors, 5xx from
  configured origins), provider-outage skips, caption catalogs per locale,
  opt-in axe check with an expiring allowlist, masking, address-bar query
  allowlist, duplicate flow-id detection.
- Manifest schema v3 (zod) with generated JSON Schema; per-flow `index.json`.
- Publisher and CLI: `flowreel publish`, `check`, `skipped`.
- Player: framework-free core (`flowreel/player`), Vue 3 `<FlowPlayer>`
  (`flowreel/vue`, default stylesheet with `--flowreel-*` properties) and
  the VitePress integration (`flowreel/vitepress`).
