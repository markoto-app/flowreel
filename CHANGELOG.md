# Changelog

All notable changes are listed here ([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)).
flowreel follows semantic versioning; while `0.x`, a minor version may break
the API. The manifest schema has its own version (currently 3).

## [Unreleased]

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
