# flowreel: decisions for the owner

Status: **decided** (see the table, the Delegated block and "Decided during the build" at the end). Originally: nothing here was decided unless it said "Decided". This file
lists the choices flowreel needs before and during its first implementation,
so the owner can answer them one by one. No code exists yet. No repository was
created, nothing was pushed, nothing was published.

Source read: `markoto-app/markoto`, shallow clone of `main` at
`df0aa694a16a3cd82e63332edb61d5360ccbbb0b` (2026-11-30), read only. File
references below (`path:line`) are into that commit.

Versions checked on the npm registry on 2026-12-05: `@playwright/test` 1.65.2,
`@axe-core/playwright` 4.14.1, `sharp` 0.35.6, `typescript` 7.0.2 (latest; the
6.x line is 6.0.3), `typescript-eslint` 8.74.0 (peer `typescript >=4.8.4 <6.1.0`,
so it does not support TS 7 yet), `eslint` 10.16.0, `prettier` 3.10.2,
`oxlint` 1.96.0, `vitest` 5.1.2 (Node `^22.12 || ^24 || >=26`), `zod` 4.6.7,
`vue` 3.5.47. npm trusted publishing needs npm CLI >= 11.5.1 on Node >= 22.14,
needs `id-token: write`, makes provenance automatically for a public repo, and
**can only be configured for a package that already exists on npm** (no
"pending publisher"; a new trusted-publisher configuration expires if it is not
used within 2 days). Sources: docs.npmjs.com/trusted-publishers,
docs.npmjs.com/cli/v11/commands/npm-trust, playwright.dev/docs/test-fixtures.

## Already decided by the owner (2026-12-05)

- Repository `markoto-app/flowreel`, public.
- Licence Apache-2.0, copyright LatentSpace Labs GmbH (relicensing the
  extracted part of markoto, which is FSL-1.1-ALv2 there).
- PubliSearch adopts first; markoto migrates later. markoto is not touched.
- Nobody publishes to npm by hand; the agent does not publish at all.
- The owner makes every design decision below.

## Decided by the owner, round by round

Answers given through the question tool; each closes the section of the same id.

| Id      | Decision (2026-12-05)                                                                                                                                                                                                                                                                                                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1      | One package with subpath exports                                                                                                                                                                                                                                                                                                                                                                  |
| A3      | ESM only, compiled `dist` (+ `src` shipped)                                                                                                                                                                                                                                                                                                                                                       |
| A5      | Peer `@playwright/test >=1.55 <2`; axe, vue, vitepress, nuxt optional peers                                                                                                                                                                                                                                                                                                                       |
| A7      | Plain `tsc`, TypeScript 6.0.x                                                                                                                                                                                                                                                                                                                                                                     |
| A11     | `flowreel.config.ts` for shared paths and URL scheme + Playwright option fixtures per project                                                                                                                                                                                                                                                                                                     |
| B1      | Fixed default `flowreel-output/`, overridable, never committed, variant directory emptied at test start                                                                                                                                                                                                                                                                                           |
| B2      | markoto's layout `<slug>/<locale>/<variant>/NN.webp`, variant names open                                                                                                                                                                                                                                                                                                                          |
| B3      | flowreel stays neutral: the publisher writes a directory; git-friendly sync as a flag                                                                                                                                                                                                                                                                                                             |
| B4      | Mirror of the latest green run; a failed variant keeps its last good output                                                                                                                                                                                                                                                                                                                       |
| B5      | Lossless WebP by default, configurable                                                                                                                                                                                                                                                                                                                                                            |
| B6      | markoto's sizes as the default (desktop 1280x800, mobile 390x720, 1x), configurable (owner's own wording; not the recommended "no defaults")                                                                                                                                                                                                                                                      |
| B7      | Locale + free-form variant name; theme and form factor declared separately                                                                                                                                                                                                                                                                                                                        |
| B9      | One zod schema, generated JSON Schema, manifest `version: 3`; the player checks with a small hand-written guard                                                                                                                                                                                                                                                                                   |
| B11     | Slug of the test title by default, an explicit id overrides; duplicate ids detected                                                                                                                                                                                                                                                                                                               |
| C1      | `.passed` sentinel file                                                                                                                                                                                                                                                                                                                                                                           |
| A2      | npm name `flowreel`, unscoped; the owner claims it with a manual `0.0.0` placeholder publish                                                                                                                                                                                                                                                                                                      |
| C2 + C3 | Failure signals are plugins: functions a project registers (given `page` and a `report()`), checked before every capture and at teardown. Two ship with flowreel and are on by default: uncaught page errors, and 5xx from the configured origins. Error toasts are NOT part of flowreel (owner: too specific); markoto writes its own signal. `console.error`, network errors, 4xx: not built in |
| C4      | 5xx counts for a configured list of origins or URL patterns, default the baseURL                                                                                                                                                                                                                                                                                                                  |
| C5      | Provider-outage skip kept; the error-code extractor is configurable                                                                                                                                                                                                                                                                                                                               |
| C6      | With retries, the passing attempt's frames win; the variant directory is emptied per attempt; the summary names the flow as flaky                                                                                                                                                                                                                                                                 |
| C7      | A highlight or annotation target that is not found fails the flow; opt-out per call                                                                                                                                                                                                                                                                                                               |
| D1      | Both: `withFlow(baseTest, options)` and `test` from `flowreel/playwright` for `mergeTests`                                                                                                                                                                                                                                                                                                        |
| D2      | Names kept: fixture `flow`, types `Flow`, `ClickOpts`, `Manifest`                                                                                                                                                                                                                                                                                                                                 |
| D3      | markoto's verb set for 0.1, without toast-specific verbs: a general `expectSignal(name)` replaces `expectErrorToast` / `expectServerError`                                                                                                                                                                                                                                                        |
| D4      | Two frames per click (approach, outcome), enforced by types, as markoto                                                                                                                                                                                                                                                                                                                           |
| D5      | Targets as CSS selectors and Playwright locators, both                                                                                                                                                                                                                                                                                                                                            |
| D6      | Hero frame kept                                                                                                                                                                                                                                                                                                                                                                                   |
| D7      | `spawn` returns `{ flow, page, context }` and accepts `newContext` options (e.g. `storageState`)                                                                                                                                                                                                                                                                                                  |
| D8      | Address bar shows the path; ids normalised through configurable patterns (settles B10 option 1); the player adds a configured host                                                                                                                                                                                                                                                                |
| D9      | Cursor as markoto; tap point for touch variants after 0.1                                                                                                                                                                                                                                                                                                                                         |
| D10     | Preparation: options (`colorMode`, `hideSelectors`, `localStorage`, `initScripts`) and a `preparePage(page, ctx)` hook                                                                                                                                                                                                                                                                            |
| D11     | Fixed configurable delay (default 150 ms) + a `settle(page)` hook; named-wait helpers as an optional export                                                                                                                                                                                                                                                                                       |
| D12     | Download viewers (PDF/text) are NOT part of flowreel; they stay app code                                                                                                                                                                                                                                                                                                                          |
| D13     | "Try next" links kept, resolved through a link resolver the project supplies; the publisher checks targets exist                                                                                                                                                                                                                                                                                  |
| E1      | Both: plain strings for single-locale projects; keys with a source-language default required when a project has several locales                                                                                                                                                                                                                                                                   |
| E2      | One directory of flat JSON per locale for the whole suite, `{name}` interpolation only                                                                                                                                                                                                                                                                                                            |
| E3      | Missing translation: source text + warning locally, failure under CI; a CLI command lists missing keys                                                                                                                                                                                                                                                                                            |
| E4      | Player strings: built-in catalogs de/fr/it/en (rm later), overridable by prop, or the host's i18n through the Nuxt/VitePress integration                                                                                                                                                                                                                                                          |
| F1      | axe opt-in per project, run on outcome frames                                                                                                                                                                                                                                                                                                                                                     |
| F2      | Default tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`; include/exclude configurable                                                                                                                                                                                                                                                                                                         |
| F3      | Configurable; default: a violation fails the flow, allowlist entries carry a reason and an expiry date                                                                                                                                                                                                                                                                                            |
| F4      | Results in `a11y.json` next to the manifest + Playwright attachment                                                                                                                                                                                                                                                                                                                               |
| Name    | Owner, 2026-12-05 late: "Ich finde übrigens flowreel doch gut, lass uns den Namen nehmen": the name flowreel is final                                                                                                                                                                                                                                                                             |

### Delegated (2026-12-05, late)

The owner, after the rounds above: "Ich sehe, das fast all deine Vorschläge immer
richtig sind, daher musst du mich ab jetzt nicht mehr fragen und kannst alle
Entscheidungen selbst treffen". Every decision not listed above is therefore
**decided as its section's Recommendation says**, by the lead on the owner's behalf,
with these adjustments that follow from the owner's own answers:

- **Nothing app-specific in flowreel** (his answers to C3 and D12). So: K2's fixture app
  tests the failure-signal plugin mechanism with a custom signal the fixture registers
  (no built-in toast detection anywhere); C3's `flowreel/nuxt` toast helper is dropped;
  J2 ships no Nuxt UI specific code; M1 stays out.
- **A10**: `sharp` is a regular dependency (B5 chose lossless WebP).
- **B10**: configurable normalising patterns (as D8). **B8**: markoto's pixel rule and
  numbers as defaults, used by the git-friendly sync. **B12**: base URL + fixed scheme,
  plus an `index.json` per flow. **B13**: dedup per variant.
- **K3/K6**: need the owner's npm account once (placeholder `0.0.0`, trusted publisher).
  Until then PubliSearch consumes a packed tarball built by CI and attached to a GitHub
  pre-release; nothing is published to npm by an agent.
- **L1**: repository rules are listed for the owner; no agent changes settings.

A later decision by the owner overrides any of these; record it in the table.

## How to read this

Each decision has: the question; what markoto does today; options with what
they mean for the two consumers (**PubliSearch**: Bun workspaces, Nuxt 4, a
planned VitePress docs site, Playwright 1.65; **markoto**: Nuxt 4 with Nuxt
Content docs inside the app, Bun, Playwright 1.65); a recommendation; what
depends on it. Groups are ordered so that earlier answers unblock later ones.

Decisions marked **[blocks code]** must be answered before the first line of
real code; everything else can be answered while the code grows.

## Contents

- A. Package and repository foundations (A1-A11)
- B. Recorded output: where frames live and what they look like (B1-B13)
- C. Pass, fail and skip (C1-C7)
- D. Authoring API (D1-D13)
- E. Captions and languages (E1-E4)
- F. Accessibility check (F1-F4)
- G. Privacy of recorded screens (G1-G3)
- H. Publisher and CLI (H1-H6)
- I. Player (I1-I9)
- J. Docs-framework integrations (J1-J4)
- K. CI, release, versioning (K1-K8)
- L. Repository hygiene and project docs (L1-L7)
- M. Leftovers from the coupling points (M1-M5)
- Summary: which decisions block the first line of code

---

## A. Package and repository foundations

### A1. One package with subpath exports, or several packages? [blocks code]

- **Question.** Is flowreel one npm package (`flowreel/playwright`,
  `flowreel/publish`, `flowreel/vue`, …) or a family (`@scope/recorder`,
  `@scope/player-vue`, …)?
- **markoto today.** No package; files spread over `tests/e2e/fixtures/`,
  `scripts/`, `shared/docs/`, `app/components/content/` (report part A table).
- **Options.**
  1. One package, subpath exports, one version. Consumers install one thing;
     the Playwright side and the player always agree on the manifest version.
     Optional parts (Vue, axe, VitePress, Nuxt) become optional peer
     dependencies, so a consumer that only records never installs Vue.
  2. A monorepo with several packages (recorder, publisher, player, nuxt,
     vitepress) and one shared `manifest` package. Each consumer installs only
     what it uses; needs workspace tooling and coordinated releases
     (changesets or similar); the manifest version has to be pinned across
     packages.
  3. Two packages: a Node side (recorder + publisher) and a browser side
     (player + integrations). Clean split of runtime environments; two
     versions to keep in step.
- **Recommendation.** 1. Two consumers, one maintainer; split later if a
  third-party user wants only the player.
- **Depends on it.** A2, A3, A5, A7, K3, K6.

### A2. Package name and scope

- **Question.** Is the npm name `flowreel` (unscoped) or scoped
  (`@markoto/flowreel`, `@latentspace/flowreel`)?
- **markoto today.** n/a. The report found `flowreel` free and `@markoto` free on
  2026-12-05; `@latentspace` exists with an unknown owner.
- **Options.**
  1. `flowreel`: short imports (`flowreel/playwright`); the name can be
     squatted before the first publish, and the first publish has to be manual
     (see header) to claim it.
  2. `@markoto/flowreel`: the owner controls the namespace (an npm org); ties
     the brand to markoto although PubliSearch is the first user.
  3. A neutral new scope.
- **Recommendation.** 1, claimed soon with a manual `0.0.0` placeholder publish
  by the owner (needed anyway before trusted publishing can be configured).
- **Depends on it.** K3, K6, H1 (CLI name usually matches).

### A3. Module format and what is shipped [blocks code]

- **Question.** ESM only? Compiled JavaScript or TypeScript source in the
  tarball?
- **markoto today.** TypeScript source run in-repo; Playwright transpiles it
  because it is not under `node_modules`.
- **Options.**
  1. ESM only, compiled `dist/*.js` + `.d.ts` + source maps, source `src/` also
     shipped for "go to definition". Works because Playwright's runner does not
     transpile TypeScript inside `node_modules`; Bun and Node both load ESM.
  2. ESM + CommonJS dual build. Only needed for CommonJS Playwright configs;
     both consumers are ESM; doubles the surface for the "dual package hazard".
  3. Ship `.ts` only. Breaks under Playwright in `node_modules` (and under Node
     without type stripping for `.vue`), so not viable for the recorder.
  4. Ship `.vue` SFC source for the player (compiled by the consumer's Vite) and
     compiled JS for everything else. Nuxt and VitePress compile SFCs from
     `node_modules` fine; plain non-Vite consumers cannot use it.
- **Recommendation.** 1 for Node-side code; for the player see I1 (4 applies if
  the player is a Vue SFC).
- **Depends on it.** A7, I1, K6.

### A4. Supported runtimes

- **Question.** Which Node versions and which Bun versions are supported, and
  is Bun only a consumer or also a runtime for the recorder?
- **markoto today.** Bun runs scripts (`scripts/build-flows.ts` uses
  `#!/usr/bin/env bun`); Playwright itself runs on Node.
- **Options.**
  1. `engines.node >= 22.14` (the trusted-publishing minimum, and Node 22 is the
     oldest active LTS line); Bun supported as installer and for the publisher
     CLI, tested in CI with one Bun version.
  2. Node `>= 20`, matching `@playwright/test`'s own floor; one more line to test,
     and `vitest` 5 already requires `^22.12` for development.
  3. Node only; Bun works but is untested.
- **Recommendation.** 1.
- **Depends on it.** K1, A6.

### A5. Dependencies and peer-dependency ranges [blocks code]

- **Question.** What is a dependency, what a peer, and how wide are the
  ranges?
- **markoto today.** `@playwright/test ^1.65.1`, `sharp` (native image library),
  Vue/Nuxt from the app.
- **Options for `@playwright/test`.** (a) peer `>=1.50 <2`, wide, tested at the
  floor and the latest; (b) peer `^1.65`, narrow, matches both consumers; (c)
  regular dependency (breaks: two Playwright copies, two `test` objects).
- **Options for image work.** see B5/A10.
- **Options for optional parts.** `@axe-core/playwright`, `vue`, `vitepress`,
  `nuxt` as optional peers (`peerDependenciesMeta.optional`), versus separate
  packages (A1 option 2).
- **Recommendation.** Peer `@playwright/test >=1.55 <2` tested at 1.55 and
  latest; optional peers for axe, vue, vitepress, nuxt.
- **Depends on it.** K1 (test matrix).

### A6. Package manager of the flowreel repository

- **Question.** npm, Bun or pnpm for flowreel's own development?
- **markoto today.** Bun (`bun.lock`). PubliSearch: Bun 1.4.5 workspaces.
- **Options.**
  1. npm: the release must run `npm publish` anyway (trusted publishing is an
     npm CLI feature); `package-lock.json` is understood by Dependabot; tests run
     on Node, the runtime Playwright uses, so nothing Bun-only leaks into the
     library.
  2. Bun: same tool as both consumers, faster installs; the release still needs
     npm for `npm publish`; risk of Bun-only behaviour going unnoticed (CI can
     add a Node job).
  3. pnpm: strict `node_modules` catches undeclared dependencies; a third tool
     for the owner.
- **Recommendation.** 1, with a CI job that installs the packed tarball into a
  Bun project (K1) so the consumers' path is tested.
- **Depends on it.** A7, A8, K1, K3.

### A7. Build tool and TypeScript version [blocks code]

- **Question.** How is `dist/` produced, and on which TypeScript?
- **markoto today.** No build.
- **Options.**
  1. Plain `tsc` (emit JS + declarations). Zero extra tools; one output per
     source file.
  2. `tsdown`/`tsup`/`unbuild` (bundling, declaration bundling). Smaller output,
     another dependency.
  3. TypeScript 7 (native, latest) for type checking and emit, with type-aware
     linting dropped or run on TS 6 separately, because `typescript-eslint`
     8.74 supports only `<6.1`.
  4. TypeScript 6.0.x for everything; move to 7 when `typescript-eslint`
     supports it.
- **Recommendation.** 1 + 4 (one compiler, type-aware lint works), revisit TS 7
  when `typescript-eslint` lists it. PubliSearch's root also pins TS 5.9 for the
  same reason.
- **Depends on it.** A9.

### A8. Unit test runner

- **Question.** Vitest, `node:test`, or `bun test`?
- **markoto today.** Vitest (`tests/unit/flowShots.test.ts` etc. import from
  `vitest`).
- **Options.** (1) Vitest 5: the ported tests run unchanged, and it can test
  the Vue player too; (2) `node:test`: no dependency, porting is a rewrite of
  the assertions; (3) `bun test`: fast, not the runtime the library runs on.
- **Recommendation.** 1.
- **Depends on it.** K1.

### A9. Lint and format

- **Question.** ESLint + typescript-eslint + Prettier, or a faster toolchain
  (oxlint, Biome)?
- **markoto today.** ESLint (with `eslint-plugin-playwright`, see the disable in
  `tests/e2e/fixtures/waits.ts:1`), its own style (no semicolons, single
  quotes).
- **Options.** (1) ESLint 10 flat config + typescript-eslint (type-aware) +
  Prettier 3; (2) the same but with `@stylistic` rules instead of Prettier
  (markoto's style); (3) Biome or oxlint (fast; no type-aware rules on the same
  level).
- **Recommendation.** 1, Prettier configured to markoto's style (no
  semicolons, single quotes) so ported code diffs stay small.
- **Depends on it.** nothing.

### A10. Image library

- **Question.** Is the native `sharp` library a hard dependency of the recorder
  and the publisher?
- **markoto today.** `sharp` encodes WebP in the recorder
  (`tests/e2e/fixtures/flow.ts:697-698`) and decodes for the pixel diff
  (`scripts/lib/flowShots.ts:36-39`).
- **Options.**
  1. `sharp` as a dependency: prebuilt binaries for Linux/macOS/Windows; Bun
     installs it without `trustedDependencies` because the binaries come as
     optional packages (to be verified in the Bun smoke test); about 10-30 MB.
  2. No native code: keep Playwright's PNG (`page.screenshot()`), decode with a
     pure-JS PNG decoder for the diff. Only PNG output (B5), larger files.
  3. `sharp` as an optional peer: PNG when absent, WebP/AVIF when present.
- **Recommendation.** 1 if B5 picks WebP/AVIF, 2 if B5 picks PNG.
- **Depends on it.** B5.

### A11. Configuration: one file, or options in code? [blocks code]

- **Question.** Where does a consumer configure flowreel (paths, variants,
  hooks)?
- **markoto today.** Constants in code (`tests/e2e/fixtures/flow.ts:481`,
  `scripts/build-flows.ts:45-47`), variants in Playwright `metadata`
  (`playwright.config.ts:104-150`).
- **Options.**
  1. Options passed in code: `withFlow(test, { outDir, … })` for the recorder,
     CLI flags for the publisher. No loader; the two sides can disagree on paths.
  2. One `flowreel.config.ts` read by both recorder and publisher (needs a TS
     loader such as `jiti` in the CLI; Playwright already loads TS for the
     recorder).
  3. Playwright option fixtures (`use: { flowreel: {…} }` per project in
     `playwright.config.ts`, typed with `defineConfig<FlowreelOptions>`), plus
     CLI flags. Per-project options come for free (locale, variant); the
     publisher cannot read the Playwright config without loading it.
  4. 2 + 3: the file holds shared paths and the URL scheme; per-project values
     stay in Playwright.
- **Recommendation.** 4 (single source of truth for paths; variants where
  Playwright already defines projects).
- **Depends on it.** B1, B2, H1, H2, D1.

---

## B. Recorded output: where frames live and what they look like

### B1. Where the recorder writes raw output [blocks code]

- **Question.** Default directory of a run's frames and manifests, and whether
  it is ever committed.
- **markoto today.** `tests/e2e/output/flows/<slug>/<locale>/<variant>/`
  (`tests/e2e/fixtures/flow.ts:481`), gitignored, wiped per variant at test
  start only for the sentinel (`:486`).
- **Options.** (1) a fixed default (`flowreel-output/` at the Playwright config's
  directory) overridable in config; (2) inside Playwright's `outputDir`
  (`test-results/`) so Playwright's own cleanup removes it, at the cost that
  Playwright deletes it at the start of every run, also for runs that only
  re-run one failed flow; (3) no default, always required.
- **Recommendation.** 1, never committed, and the whole variant directory (not
  only the sentinel) emptied at test start so stale frames cannot survive.
- **Depends on it.** B2, H2.

### B2. Directory layout and file naming [blocks code]

- **Question.** How are flows, locales, variants and frames laid out on disk?
- **markoto today.** `<slug>/<locale>/<theme>-<form>/NN.webp` +
  `manifest.json` + `.passed`; frames numbered in capture order with
  hash dedup (`tests/e2e/fixtures/flow.ts:699-708`); variant names a fixed union
  of four (`:121-125`).
- **Options.**
  1. markoto's layout unchanged: markoto migrates with zero URL change.
  2. Separate axes as directories `<slug>/<locale>/<theme>/<form>/`: easier to
     add an axis (e.g. `contrast`), longer URLs, markoto's URLs change.
  3. Flat per flow with variant in the file name
     (`<slug>/<locale>.<variant>.manifest.json`, frames by content hash
     `ab12cd.webp` shared across variants): no duplicate frames between
     variants, cacheable forever (immutable names); a frame's name says nothing
     about its position.
  4. 1 with content-hashed frame names instead of numbers: stable across runs
     when a frame is unchanged, so the pixel-diff step (B8) is only needed for
     near-identical frames.
- **Recommendation.** 1 for the first version (markoto compatibility), with the
  variant set made open (any string from config) rather than four fixed names.
- **Depends on it.** B3, B11, H2, I5.

### B3. Where published frames live (the owner's example) [blocks code for the publisher only]

- **Question.** After a green run, where do frames and manifests go so the docs
  site can serve them?
- **markoto today.** Committed into the app repo at `public/flows/` (91 MB for
  four variants of `en`), refreshed by a rolling pull request
  (`.github/workflows/publish-flow-shots.yml`).
- **Options.**
  1. **Committed in the consumer repo** (markoto's way). Reviewable in a pull
     request (a reviewer sees changed screenshots), works offline, needs the
     pixel-stable sync (B8) to keep git small; repo grows with every visible
     change (markoto: about 91 MB for 4 variants × 1 locale; PubliSearch with
     2 forms × 3-5 locales would be in the same range).
  2. **Git LFS** in the consumer repo. Same review flow, history stays small;
     LFS bandwidth quotas on GitHub, an extra tool for every clone and CI job.
  3. **CI build artifact** baked into the docs image (the report's
     recommendation for PubliSearch): nothing in git; the docs build needs the
     latest green flows run's artifact; no human review of screenshot changes
     unless CI posts a visual summary; artifacts expire (90 days by default).
  4. **Object storage** (S3-compatible bucket, content-hashed names, the
     manifest pointing at absolute URLs): nothing in git, served by a CDN,
     old frames can be kept forever cheaply; needs credentials in CI and a
     bucket per project; the player must allow a cross-origin base URL.
- **flowreel's role.** flowreel can stay neutral (the publisher writes a
  directory; what happens to it is the consumer's choice) or ship adapters
  (git-friendly sync, S3 upload).
- **Recommendation.** flowreel writes a directory (all four options remain
  possible); the git-friendly sync is a flag. Per project: PubliSearch 3,
  markoto stays on 1.
- **Depends on it.** B4, B8, H2, K8 (reusable workflow).

### B4. Are old frames kept?

- **Question.** When a flow changes or disappears, are previous frames deleted
  or kept (for older docs versions, caches, rollbacks)?
- **markoto today.** Deleted: frames the new run lacks are removed
  (`scripts/lib/flowShots.ts:131-135`); flows no page embeds and variants no
  longer recorded are garbage-collected (`scripts/build-flows.ts:178-`). A
  variant whose test failed keeps its last good output (`:160-170`).
- **Options.** (1) mirror the latest green run exactly (markoto); (2) keep
  everything, content-hashed (needs B2 option 3/4); (3) keep the last N runs
  under a run id.
- **Recommendation.** 1, plus keeping last-good output of failed variants.
- **Depends on it.** B3.

### B5. Image format and quality

- **Question.** PNG, lossless WebP, lossy WebP or AVIF, and at what quality?
- **markoto today.** Lossless WebP, `effort: 4`
  (`tests/e2e/fixtures/flow.ts:698`), viewport-only screenshots.
- **Options.**
  1. Lossless WebP (markoto): exact UI pixels, roughly 30-50% smaller than PNG,
     every current browser.
  2. Lossy WebP (quality 85-90): several times smaller; slight artefacts on text;
     makes pixel-diff thresholds noisier.
  3. AVIF: smallest, slow to encode (matters at hundreds of frames), sharp
     supports it.
  4. PNG straight from Playwright: no native dependency (A10), biggest files.
- **Recommendation.** 1 as default, configurable.
- **Depends on it.** A10, B8.

### B6. Viewport sizes and device scale factor

- **Question.** Which viewports, and are frames captured at 1x or 2x?
- **markoto today.** Desktop 1280×800, mobile 390×720 with `isMobile` and
  `hasTouch` (`playwright.config.ts:33,46`), both from `devices['Desktop
Chrome']` (scale 1).
- **Options.** (1) markoto's sizes at 1x: small files, slightly soft on HiDPI
  screens; (2) the same at 2x: crisp, about 4× the pixels and bytes; (3)
  flowreel ships no defaults, every project sets its own.
- **Recommendation.** 3, documenting markoto's sizes as an example; 1x unless a
  project chooses otherwise.
- **Depends on it.** I5.

### B7. Variant axes (locale, colour scheme, form factor)

- **Question.** Which axes exist, which are mandatory, and how is a project's
  variant declared?
- **markoto today.** Playwright project `metadata: { locale, variant }` with
  variant one of four strings (`playwright.config.ts:104-150`); the fixture
  derives the theme from the variant prefix (`flow.ts:491`).
- **Options.** (1) fixed axes locale × theme × form (markoto); (2) locale +
  free-form variant string, theme and form declared separately for the
  recorder's colour-mode preseed and the player's fallback; (3) arbitrary named
  axes.
- **Recommendation.** 2.
- **Depends on it.** B2, I5, D10.

### B8. How a frame is replaced (pixel-diff rule)

- **Question.** When does a new frame replace a published one?
- **markoto today.** Only if visibly different: same size and no 16×16 tile (on
  4 grids shifted by 8 px) with ≥ 24 pixels whose channels moved > 24
  (`scripts/lib/flowShots.ts:31`), pinned by unit tests. Manifests rewritten
  only if they differ beyond random ids (`:76`).
- **Options.** (1) markoto's rule and numbers as defaults, configurable;
  (2) always replace (fine for B3 options 3/4); (3) perceptual metric (SSIM,
  pixelmatch) — new numbers to calibrate, markoto's calibration lost.
- **Recommendation.** 1, used only when the publisher's git-friendly mode is on.
- **Depends on it.** B3, B5, B10.

### B9. Manifest format and versioning [blocks code]

- **Question.** What is in a manifest, where is its schema defined, and how is
  it versioned?
- **markoto today.** TypeScript type with `version: 2` in the recorder
  (`flow.ts:131-150`) and a second, older copy in the player
  (`app/components/content/Flow.vue:67`); the player refuses unknown versions.
- **Options.**
  1. One zod schema in `flowreel` (validated by the player and the publisher),
     JSON Schema generated from it and published in the package, `version: 3`
     with the v2 shape plus actors and new fields (axe results, locale of the
     captions). The manifest version is independent of the package version.
  2. Plain TypeScript types + a hand-written JSON Schema; no runtime validation
     in the player (smaller bundle, no zod in the browser).
  3. Keep v2 exactly, add fields only as optional (markoto's old manifests stay
     valid without a bump).
- **Recommendation.** 1 for the Node side; the player validates with a small
  hand-written guard rather than shipping zod to readers.
- **Depends on it.** B10, B12, F3, I8, M3.

### B10. Manifest stability between runs

- **Question.** How are random ids in recorded paths kept from churning
  manifests?
- **markoto today.** A regex for markoto's `/d|w|p/<id>` routes
  (`scripts/lib/flowShots.ts:76-78`).
- **Options.** (1) a configurable list of normalising regexes in config; (2) the
  recorder replaces ids at capture time (the address bar then shows `<id>`);
  (3) none.
- **Recommendation.** 1.
- **Depends on it.** B8, G1.

### B11. Flow identity [blocks code]

- **Question.** What identifies a flow: its test title, or an explicit id?
- **markoto today.** The slugified test title (`flow.ts:480,1115`); a rename
  breaks every embed.
- **Options.** (1) test title (markoto, compatible); (2) explicit id
  (`test('…', { annotation: { type: 'flow', description: 'publish-a-widget' } })`
  or `flow.id('…')`), title free to change; (3) title by default, explicit id
  overrides. All need duplicate-id detection across the suite.
- **Recommendation.** 3.
- **Depends on it.** B2, B12, H4.

### B12. URL scheme the player fetches

- **Question.** Which URL does the player build for a flow, and is it
  configurable?
- **markoto today.** `${origin}/flows/<id>/<locale>/<variant>/manifest.json`
  (`Flow.vue:132-134`), then up to 8 requests through the fallback chain
  (`:142-171`).
- **Options.** (1) a base URL + fixed scheme mirroring B2; (2) a URL template
  string; (3) the publisher writes an `index.json` per flow listing available
  locales and variants, so the player makes one request and picks, instead of
  probing with 404s.
- **Recommendation.** 1 + 3.
- **Depends on it.** B2, B3, I5.

### B13. Frame deduplication

- **Question.** Is an identical consecutive screenshot stored once?
- **markoto today.** SHA-256 of the encoded WebP within one variant
  (`flow.ts:699-708`).
- **Options.** (1) per variant (markoto); (2) across variants and locales
  (needs B2 option 3); (3) none.
- **Recommendation.** 1.
- **Depends on it.** B2.

---

## C. Pass, fail and skip

### C1. Pass sentinel [blocks code]

- **Question.** How does the publisher know a variant's recording is trustworthy?
- **markoto today.** An empty `.passed` file written only when
  `testInfo.status === 'passed'` and expected (`flow.ts:970-973`), removed at test
  start (`:486`); the publisher skips variants without it
  (`scripts/build-flows.ts:160-170`) and exits non-zero when nothing passed
  (`:92`).
- **Options.** (1) `.passed` file (markoto); (2) `status` field in the manifest
  (one file, but a half-written manifest of a crashed run may be mistaken);
  (3) a run-level index written by a Playwright reporter.
- **Recommendation.** 1.
- **Depends on it.** H2.

### C2. What fails a flow beyond assertions

- **Question.** Which runtime signals fail a flow automatically?
- **markoto today.** Unexpected error toasts and 5xx responses from the app
  origin, checked before every capture and at teardown (`flow.ts:507-518, 971`).
- **Options (combinable).** 5xx from configured origins; error toasts via a hook
  (C3); uncaught page errors (`page.on('pageerror')`); `console.error`;
  failed requests (network errors); 4xx on API routes.
- **Recommendation.** 5xx + toasts on by default, `pageerror` on by default
  (cheap, catches broken hydration), the others opt-in.
- **Depends on it.** C3, C4, C5.

### C3. Error-toast hook contract

- **Question.** How does the app tell flowreel an error toast appeared?
- **markoto today.** A test-only Nuxt plugin watches Nuxt UI's `useToast` and
  calls `window.__flowErrorToast({ title, description })`
  (`app/plugins/test-handles.client.ts:1-34`), installed by `exposeBinding`
  (`flow.ts:389-396`).
- **Options.** (1) keep the binding, rename it `window.__flowreel.errorToast`,
  ship a small helper for Nuxt UI (`flowreel/nuxt`) and document the
  contract; (2) DOM-based: a selector for error toasts
  (`[data-flowreel-error]` or a role/class), no app code, but Nuxt UI renders no
  colour marker (the reason markoto chose 1); (3) both, app picks.
- **Recommendation.** 3.
- **Depends on it.** J2.

### C4. Which origins count for 5xx

- **Question.** Which responses' 5xx fail a flow?
- **markoto today.** Only the `baseURL` origin (`flow.ts:405, 498`).
- **Options.** (1) baseURL only (misses an API on another origin; PubliSearch's
  Nuxt dev server and backend run on different ports); (2) a configured list of
  origins or URL patterns; (3) every origin except a deny list.
- **Recommendation.** 2, defaulting to the baseURL.
- **Depends on it.** C2.

### C5. Provider outages that skip instead of fail

- **Question.** Keep markoto's "declared provider outage → skipped, last good
  frames stay"?
- **markoto today.** `flow.allowProviderOutage` + `skipForProviderOutage`, 502/503/504
  with a registered error code (`tests/e2e/fixtures/failureSignals.ts:52-82`),
  marker file `.skipped-provider-unavailable` (`scripts/lib/flowSkips.ts:10`).
  The error code is read from `{ data: { code } }` or `{ code }`
  (`failureSignals.ts:85-90`).
- **Options.** (1) keep, with the error-code extractor configurable (other
  apps answer e.g. `{ error: "<code>" }`); (2) drop (simpler; flows needing live
  providers handle it themselves).
- **Recommendation.** 1.
- **Depends on it.** H3.

### C6. Retries

- **Question.** With Playwright retries, which attempt's frames win?
- **markoto today.** `retries: 2` on CI (`playwright.config.ts:68`); each attempt
  rewrites the same directory, so the last attempt wins.
- **Options.** (1) last attempt (current); (2) only first-attempt passes count
  (a flaky flow is not published); (3) per-attempt directories.
- **Recommendation.** 1, with the attempt number recorded in the manifest.
- **Depends on it.** nothing.

### C7. Strict mode for highlights and annotations

- **Question.** Does a highlight selector that matches nothing fail the flow?
- **markoto today.** Warn locally, fail with `CI=true` or `FLOW_STRICT=1`
  (`flow.ts:539, 619-624`).
- **Options.** (1) same, env var renamed `FLOWREEL_STRICT`; (2) always fail;
  (3) a config option.
- **Recommendation.** 3 defaulting to markoto's behaviour.
- **Depends on it.** D5.

---

## D. Authoring API

### D1. How a consumer gets the `flow` fixture [blocks code]

- **Question.** What does the consumer write to get `flow` into its tests?
- **markoto today.** `test` exported from the fixture file, with markoto's
  `editor` fixture alongside (`flow.ts:476`).
- **Options.**
  1. `withFlow(baseTest, options)` returns an extended `test` (report's
     sketch): works with any existing custom `test`.
  2. `import { test } from 'flowreel/playwright'` plus `mergeTests(appTest,
flowTest)`: idiomatic Playwright; options via `test.use()` / config.
  3. Both (2 built on top of 1).
- **Recommendation.** 3.
- **Depends on it.** A11.

### D2. Fixture and type names

- **Question.** Keep `flow` as the fixture name and `Flow`, `ClickOpts`,
  `Manifest` as type names?
- **markoto today.** As listed (`flow.ts:87-303`).
- **Options.** (1) keep (markoto migrates by changing imports only); (2) rename
  (`reel`, `recorder`).
- **Recommendation.** 1.
- **Depends on it.** nothing.

### D3. The step verbs

- **Question.** Which verbs does `flow` offer in version 0.1?
- **markoto today.** `step, shot, click, type, hover, narrate, heading, skipNext,
next, spawn, expectErrorToast, expectServerError, allowProviderOutage`
  (`flow.ts:233-303`).
- **Options.** (1) exactly markoto's set; (2) plus `fill` (instant, no per-key
  typing), `press`, `select`, `check`, `scrollTo`; (3) a smaller core (`step`,
  `shot`, `click`, `type`) with the rest later.
- **Recommendation.** 1 for 0.1; additions on demand.
- **Depends on it.** D4.

### D4. Approach and outcome frames

- **Question.** Does every click record two frames by default, and is the
  "result or chain" rule enforced by types?
- **markoto today.** Yes; a discriminated union makes a bare click a type error
  (`flow.ts:157-195`).
- **Options.** (1) keep; (2) one frame per action by default, outcome on request
  (fewer frames, less storytelling).
- **Recommendation.** 1.
- **Depends on it.** nothing.

### D5. Highlights and annotations

- **Question.** Are targets given as CSS selectors or Playwright locators, and
  which annotation kinds exist?
- **markoto today.** Selector strings resolved at capture (`flow.ts:612-656`);
  kinds `arrow | box | pin` (`:95`).
- **Options.** (1) selectors (markoto); (2) locators (type-safe, reuse page
  objects; `getByRole` works); (3) both.
- **Recommendation.** 3.
- **Depends on it.** C7.

### D6. Hero frame

- **Question.** Keep the hero flag ("first marked outcome wins")?
- **markoto today.** Yes (`flow.ts:718-719`), not rendered by the current player
  (`Flow.vue:509`), used by the strip.
- **Options.** (1) keep; (2) drop.
- **Recommendation.** 1.
- **Depends on it.** I7.

### D7. Actors (`flow.spawn`)

- **Question.** What does `spawn` return, and how does an app attach its own page
  objects to a spawned actor?
- **markoto today.** `{ flow, page, editor }` with markoto's `EditorPage`
  (`flow.ts:305-315, 892`); context inherits viewport and colour scheme, grants
  clipboard (`:879-883`).
- **Options.** (1) `{ flow, page, context }` and the app wraps it; (2) an
  `onSpawn(page)` hook in options returning app helpers (typed generic);
  (3) also accept `newContext` options (e.g. `storageState` for a signed-in
  actor).
- **Recommendation.** 1 + 3.
- **Depends on it.** nothing.

### D8. Address bar

- **Question.** What does a frame's address bar show?
- **markoto today.** Path + query of the page, or an override for non-app pages
  (`flow.ts:692`, `ShotOpts.addressBar`).
- **Options.** (1) path only (the player adds a configured host); (2) full URL
  (shows `localhost:port` unless rewritten); (3) path with id normalisation
  (B10).
- **Recommendation.** 1 + 3.
- **Depends on it.** B10, G1.

### D9. Cursor and touch

- **Question.** How is the cursor recorded, and what do mobile frames show?
- **markoto today.** An init script records pointer coordinates and the path, a
  stale cursor is dropped (`flow.ts:351-368, 568-610`); touch projects get
  `isTouch` in the player (`Flow.vue:538`).
- **Options.** (1) keep; (2) on touch variants record a tap point (ripple) rather
  than a cursor.
- **Recommendation.** 1, 2 later.
- **Depends on it.** I6.

### D10. Init scripts and app-specific preparation

- **Question.** How does a consumer prepare pages (colour mode, hidden dev UI,
  dismissed tours)?
- **markoto today.** Hard-coded: `nuxt-color-mode` localStorage key
  (`flow.ts:422-428`), markoto's editor-tour key (`:433-439`), Nuxt devtools CSS
  (`:441-458`).
- **Options.** (1) options `colorMode: { storageKey, values }`, `hideSelectors`,
  `localStorage: {…}`, `initScripts: []`; (2) only a generic
  `preparePage(page, ctx)` hook; (3) both.
- **Recommendation.** 3.
- **Depends on it.** B7.

### D11. Waiting before a capture

- **Question.** How does flowreel wait for the page to settle before a
  screenshot?
- **markoto today.** A fixed 150 ms (`flow.ts:560-566`, helper in
  `tests/e2e/fixtures/waits.ts`).
- **Options.** (1) fixed delay, configurable; (2) Playwright's screenshot
  `animations: 'disabled'` + `caret: 'hide'` (deterministic, but stops
  animations the reader should see in progress); (3) a consumer `settle(page)`
  hook; (4) 1 + 3.
- **Recommendation.** 4; ship the named-wait helpers as an optional export.
- **Depends on it.** nothing.

### D12. Download viewers (PDF, text files)

- **Question.** Ship the PDF/text viewers that let a flow screenshot a download?
- **markoto today.** `tests/e2e/fixtures/downloadViewer.ts`, pdf.js 4.10.38 from
  jsDelivr at test time (`:13`).
- **Options.** (1) ship, CDN as today (network needed in CI); (2) ship with
  `pdfjs-dist` as an optional peer served locally; (3) leave out.
- **Recommendation.** 2, after 0.1.
- **Depends on it.** nothing.

### D13. "Try next" links

- **Question.** Keep `flow.next({ slug, why })` and the check that every next slug
  resolves to a page?
- **markoto today.** `flow.ts:263, 863`; resolved via an embed index
  (`shared/docs/flowDocPages.ts`).
- **Options.** (1) keep, resolution through the player's link resolver prop;
  (2) drop.
- **Recommendation.** 1.
- **Depends on it.** H4, I1.

---

## E. Captions and languages

### E1. Inline captions, catalogs, or both

- **Question.** How is a caption written so one flow renders in several
  languages?
- **markoto today.** Inline English strings; a comment says translators edit
  manifests (`flow.ts:25-29`), which does not work because manifests are
  regenerated.
- **Options.**
  1. Keys with a source-language default: `flow.click(c('widget.publish',
'Veröffentlichen klicken'), …)`, resolved per project locale from catalogs.
  2. Plain strings as keys (gettext style): the source text is the key;
     editing the source text orphans translations.
  3. Inline only, one spec per language.
  4. Both: plain strings allowed when a project has one locale; keys required
     when it has several.
- **Recommendation.** 4.
- **Depends on it.** E2, E3.

### E2. Catalog format and location

- **Question.** Where do translations live and in which format?
- **markoto today.** n/a.
- **Options.** (1) one JSON per locale next to each spec
  (`publish.spec.ts` + `publish.captions.fr.json`); (2) one directory of JSON per
  locale for the whole suite; (3) reuse the app's i18n catalogs (vue-i18n JSON);
  (4) YAML.
- **Recommendation.** 2, flat JSON, interpolation `{name}` only.
- **Depends on it.** E1.

### E3. Fallback and strictness

- **Question.** What happens when a translation is missing?
- **markoto today.** n/a.
- **Options.** (1) fall back to the source text and warn; fail under CI;
  (2) always fail; (3) always fall back.
- **Recommendation.** 1, plus a CLI command listing missing keys per locale.
- **Depends on it.** H1.

### E4. Player UI strings

- **Question.** Where do the player's own strings (play, next, slide x of y)
  come from?
- **markoto today.** markoto's `useAreaI18n()` `docs.flow.*` (`Flow.vue:109`).
- **Options.** (1) built-in catalogs for de/fr/it/en (rm later), overridable by
  prop; (2) English defaults only, consumer passes strings; (3) the host's i18n
  through the Nuxt/VitePress integration.
- **Recommendation.** 1 + 3.
- **Depends on it.** I1.

---

## F. Accessibility check

### F1. When axe runs

- **Question.** Opt-in axe at every capture, once per page state, or once per
  flow?
- **markoto today.** None.
- **Options.** (1) every capture (thorough, slow: about 100-500 ms per run);
  (2) only on outcome frames; (3) once per distinct URL path; (4) per flow end.
- **Recommendation.** 2, opt-in per project.
- **Depends on it.** F2-F4.

### F2. Which rules

- **Question.** Which axe tags or rules apply by default?
- **Options.** (1) `wcag2a, wcag2aa, wcag21a, wcag21aa`; (2) plus `wcag22aa`;
  (3) plus `best-practice`.
- **Recommendation.** 2 (WCAG 2.2 is the current W3C recommendation; axe can
  test only part of it either way), configurable `include`/`exclude` selectors.
- **Depends on it.** F3.

### F3. Fail or report

- **Question.** Does a violation fail the flow or only show in the report?
- **Options.** (1) fail, with an allowlist entry carrying reason and expiry date
  (an expired entry fails); (2) report only (manifest + summary); (3)
  configurable per project.
- **Recommendation.** 3, default fail with the allowlist.
- **Depends on it.** F4, B9.

### F4. Where results are recorded

- **Question.** Do axe results go into the manifest, a separate file, or only the
  test report?
- **Options.** (1) per frame in the manifest (the player could show them; makes
  manifests churn); (2) `a11y.json` next to the manifest; (3) Playwright
  attachments only.
- **Recommendation.** 2 + 3.
- **Depends on it.** B9.

---

## G. Privacy of recorded screens

### G1. Masking on-screen data

- **Question.** Does flowreel mask parts of the screen (names, e-mail addresses,
  tokens) before saving a frame?
- **markoto today.** No masking; flows use seeded test accounts.
- **Options.** (1) a `mask` option (selectors/locators) passed to Playwright's
  `screenshot({ mask, maskColor })` globally and per step; (2) a CSS
  `[data-flowreel-mask]` convention the app adds; (3) none, policy is "fixture
  data only".
- **Recommendation.** 1 + 2, plus the documented policy of 3.
- **Depends on it.** nothing.

### G2. Text that leaves the browser

- **Question.** Which recorded text could leak data: captions (author-written),
  address-bar paths (ids, query strings), axe output (DOM snippets)?
- **Options.** (1) strip query strings from address bars by default; (2) keep
  them; (3) an allowlist of query parameters.
- **Recommendation.** 3, default empty; axe output written without HTML
  snippets unless asked.
- **Depends on it.** D8, F4.

### G3. Telemetry

- **Question.** Does flowreel ever send anything anywhere?
- **Options.** (1) never (no telemetry, no CDN at runtime of the player);
  (2) optional.
- **Recommendation.** 1, written into the README.
- **Depends on it.** D12 (the CDN pdf.js), I4.

---

## H. Publisher and CLI

### H1. CLI name and commands

- **Question.** What is the binary called and what does it do?
- **markoto today.** `bun scripts/build-flows.ts [--summary FILE]`,
  `scripts/flows-skipped-summary.ts`.
- **Options.** `flowreel publish` (copy passed variants), `flowreel skipped`
  (outage list, GitHub annotations), `flowreel check` (every embed resolves,
  every next slug exists, missing caption translations), `flowreel gc`.
- **Recommendation.** `publish`, `check`, `skipped` in 0.1; `gc` as part of
  `publish`.
- **Depends on it.** A2, A11.

### H2. What `publish` copies

- **Question.** All passed variants, or only flows a docs page embeds?
- **markoto today.** Only embedded flows (`scripts/build-flows.ts:217-`), so a
  flow nobody embeds keeps its test value but is not shipped.
- **Options.** (1) embedded only (needs the scanner, H4); (2) all passed;
  (3) configurable.
- **Recommendation.** 3, default embedded-only when a docs directory is
  configured.
- **Depends on it.** H4, B3.

### H3. Summary output

- **Question.** What does `publish` report?
- **markoto today.** Console lines + optional Markdown table
  (`scripts/lib/flowShots.ts:157`), GitHub `::warning` lines for skips
  (`scripts/lib/flowSkips.ts`).
- **Options.** (1) Markdown + JSON (`--json`) + GitHub annotations when
  `GITHUB_ACTIONS` is set; (2) Markdown only.
- **Recommendation.** 1.
- **Depends on it.** K8.

### H4. Embed scanner patterns

- **Question.** Which syntaxes count as "a page embeds flow X"?
- **markoto today.** Nuxt Content MDC `::flow{id="…"}` only
  (`shared/docs/flowDocPages.ts:16`); routes as `/docs/<path>` (`:27-31`).
- **Options.** (1) built-in patterns for `::flow{id}`, `<Flow id>`,
  `<FlowPlayer id>`, user regexes added in config; (2) a scanner function in
  config.
- **Recommendation.** 1, plus a configurable file-to-route mapper.
- **Depends on it.** J1, J2.

### H5. Exit codes

- **Question.** When does `publish` fail?
- **markoto today.** Exit 1 when no variant passed (`scripts/build-flows.ts:92`).
- **Options.** (1) same; (2) also fail when an embedded flow has no output at all;
  (3) a `--min-passed` ratio.
- **Recommendation.** 1 + 2.
- **Depends on it.** nothing.

### H6. Reusable "screenshot pull request" workflow

- **Question.** Ship a reusable GitHub workflow that runs flows and opens a
  rolling screenshot PR (coupling point 8)?
- **markoto today.** Per-project workflow
  (`.github/workflows/publish-flow-shots.yml`).
- **Options.** (1) yes, as `markoto-app/flowreel/.github/workflows/…@vX`;
  (2) document a recipe only.
- **Recommendation.** 2 for now.
- **Depends on it.** B3.

---

## I. Player

### I1. Technology [blocks player code only]

- **Question.** Vue components, a framework-free web component, or both?
- **markoto today.** Three Nuxt-coupled Vue SFCs, 1,161 lines
  (`app/components/content/Flow.vue`, `FlowFrame.vue`, `FlowStrip.vue`).
- **Options.**
  1. Plain Vue 3 SFCs (no Nuxt): both consumers are Vue; VitePress and Nuxt use
     them natively; SSR of the first frame possible; non-Vue sites cannot use it.
  2. A custom element (`<flow-player>`), framework-free, with thin Vue
     wrappers: works anywhere (also Starlight, plain HTML); SSR needs
     declarative shadow DOM or a light-DOM fallback; Vue props → attributes
     mapping.
  3. Vue first, web component later from the same logic (a framework-free core
     module that both use).
- **Recommendation.** 3.
- **Depends on it.** A3, I2-I9, J1-J3.

### I2. Styling and theming

- **Question.** How is the player styled and themed?
- **markoto today.** Tailwind utilities with Nuxt UI tokens (`text-muted`).
- **Options.** (1) a default stylesheet using `--flowreel-*` custom properties,
  light DOM, consumers override variables (PubliSearch maps them to its `--ps-*`
  tokens); (2) shadow DOM (isolation, harder to theme); (3) unstyled + classes.
- **Recommendation.** 1.
- **Depends on it.** I1.

### I3. Keyboard and screen-reader behaviour

- **Question.** What is the accessibility contract of the player?
- **markoto today.** Focusable container, ← → and Space
  (`Flow.vue:348-359`), labelled buttons; slide images have `alt=""`
  (`FlowFrame.vue:246-249`), the caption carries the meaning.
- **Options.** (1) markoto's keys + `aria-live="polite"` caption region +
  `aria-roledescription="slide"` + "slide x of y"; (2) plus Home/End; (3) plus
  a "show all steps as a list" mode (all frames as images with captions as alt
  text, printable, readable without the slideshow).
- **Recommendation.** 1 + 2 + 3; autoplay off by default and never under
  `prefers-reduced-motion`.
- **Depends on it.** I1.

### I4. Loading

- **Question.** When does the player fetch manifests and frames?
- **markoto today.** Client-only fetch after hydration (`Flow.vue:173-190`),
  `loading="lazy"` images.
- **Options.** (1) fetch the manifest when the player scrolls into view
  (IntersectionObserver), preload the next frame; (2) at mount; (3) the first
  frame server-rendered (static `<img>` for SEO and no-JS), the rest on demand.
- **Recommendation.** 1 + 3.
- **Depends on it.** B12.

### I5. Variant resolution in the player

- **Question.** How does the player pick locale, theme and form factor, and in
  which fallback order?
- **markoto today.** Theme from `useColorMode`, form from the viewport; one axis
  at a time, theme before form, then the default locale (`Flow.vue:142-171`).
- **Options.** (1) same order, inputs as props with sensible browser defaults
  (`prefers-color-scheme`, width breakpoint); (2) form factor by container width
  rather than window width.
- **Recommendation.** 1 with 2.
- **Depends on it.** B7, B12.

### I6. Slide state in the URL

- **Question.** Keep `?slide-<id>=N` URL sync?
- **markoto today.** Yes, via `@vueuse/router` (`Flow.vue:228-247`).
- **Options.** (1) keep, using `history.replaceState` (no router dependency);
  (2) opt-in prop; (3) drop.
- **Recommendation.** 2.
- **Depends on it.** nothing.

### I7. Strip component

- **Question.** Ship `FlowStrip` (static light/dark row of chosen frames for
  landing pages)?
- **markoto today.** `FlowStrip.vue` + `shared/docs/flowStrip.ts`.
- **Options.** (1) yes; (2) later.
- **Recommendation.** 2.
- **Depends on it.** D6.

### I8. Unknown or missing manifests

- **Question.** What does the player show when the manifest version is unknown
  or no frames were published (docs built without frames)?
- **markoto today.** Refuses unknown versions; errors otherwise.
- **Options.** (1) a placeholder card with the flow title and a slot for the
  host's text; (2) render nothing.
- **Recommendation.** 1.
- **Depends on it.** B9.

### I9. Internal gallery

- **Question.** Ship a page listing every recorded flow (for review)?
- **markoto today.** `app/pages/docs/_internal/flows.vue` +
  `server/api/_internal/flows-index.get.ts`.
- **Options.** (1) a static HTML gallery written by `flowreel publish
--gallery`; (2) none.
- **Recommendation.** 1, later.
- **Depends on it.** H1.

---

## J. Docs-framework integrations

### J1. VitePress helper

- **Question.** What does `flowreel/vitepress` provide?
- **Options.** (1) `enhanceApp` registration of `<FlowPlayer>`, locale from
  VitePress `useData().lang`, theme from VitePress's `isDark`, SSR-safe;
  (2) also a Markdown-it plugin for a `::: flow id` container.
- **Recommendation.** 1, 2 later. VitePress version: 1.6.x (2.0 is alpha).
- **Depends on it.** I1, H4.

### J2. Nuxt module

- **Question.** What does `flowreel/nuxt` provide?
- **Options.** (1) registers components, maps `useColorMode`, `@nuxtjs/i18n`
  locale and `NuxtLink`; (2) plus the error-toast plugin for Nuxt UI, enabled by
  a runtime flag and absent in production builds; (3) plus Nuxt Content MDC
  component name `flow` for markoto.
- **Recommendation.** 1 + 2 + 3.
- **Depends on it.** I1, C3.

### J3. Other frameworks

- **Question.** Any other integration in 0.x (Astro/Starlight, React)?
- **Recommendation.** No; the web component (I1 option 3) covers them later.

### J4. Example apps in the repo

- **Question.** Which example apps live in flowreel?
- **Options.** (1) a tiny static fixture app (self-test) only; (2) plus an
  `examples/vitepress` docs site embedding recorded flows; (3) plus a Nuxt
  example.
- **Recommendation.** 1 for 0.1, 2 with the player.
- **Depends on it.** K2, L5.

---

## K. CI, release, versioning

### K1. What CI runs

- **Question.** Which jobs on pull requests and `main`?
- **Options.** lint, typecheck, unit tests; Playwright self-test (Chromium; plus
  Firefox?); `npm pack` + install into a Bun project and a Node project (smoke
  test of the published shape); Node matrix (22, 24, 26); Playwright at the peer
  floor and latest; actionlint and zizmor on workflows; action SHAs pinned;
  `permissions: contents: read`.
- **Recommendation.** All of the above, Chromium only.
- **Depends on it.** A4-A8.

### K2. Self-test fixture app

- **Question.** What does the recorder's own e2e test run against?
- **Options.** (1) a few static HTML pages served by a tiny Node server on
  `127.0.0.1:0` (ephemeral port) from Playwright's `webServer`; (2) a Vite app;
  (3) the VitePress example.
- **Recommendation.** 1, with pages that raise a 5xx and an error toast on
  purpose to test C2-C4, and an injected contrast violation to test F3.
- **Depends on it.** J4.

### K3. Release process

- **Question.** What triggers a release and who approves it?
- **Options.**
  1. Push of a `v*` tag created by the owner → workflow builds, tests, `npm
publish` with OIDC (provenance automatic).
  2. A GitHub release published by the owner → the same.
  3. changesets / release-please opening a "release PR"; merging publishes.
  4. Any of these with npm's **staged publish** (`npm stage publish`), so the
     owner approves each version on npmjs.com; and a protected GitHub
     environment `npm` requiring the owner's approval.
- **Recommendation.** 1 + 4.
- **Depends on it.** A2, A6, K4, K5. Note: the first version must be published
  by the owner by hand before the trusted publisher can be configured.

### K4. Versioning

- **Question.** Which versioning rules apply?
- **Options.** (1) SemVer, `0.x` with breaking changes in minor versions,
  manifest schema version independent; (2) start at `1.0.0`.
- **Recommendation.** 1.
- **Depends on it.** K5.

### K5. Changelog

- **Question.** How is `CHANGELOG.md` written?
- **Options.** (1) by hand per release (Keep a Changelog); (2) changesets files
  per PR; (3) generated from commit messages.
- **Recommendation.** 1 while one person maintains it.
- **Depends on it.** K3.

### K6. Consuming before the first npm release

- **Question.** How does PubliSearch use flowreel before `0.1.0` is on npm?
- **Options.**
  1. `bun link` locally, never committed (the report's suggestion): fine for
     development, nothing for CI.
  2. A git dependency on a tag (`github:markoto-app/flowreel#v0.1.0-rc.1`):
     Playwright will not transpile TS in `node_modules`, and Bun does not run a
     dependency's `prepare` script unless it is in `trustedDependencies`; so
     either `dist/` is committed on release tags or PubliSearch trusts
     flowreel's build script.
  3. An npm prerelease under a `next` dist-tag (`0.1.0-rc.1`): normal install,
     provenance; needs the trusted publisher first (manual first publish).
  4. The packed tarball attached to a GitHub release, installed by URL: no npm
     needed; a GitHub release is a release (the owner decides).
- **Recommendation.** 3 (it also exercises the release path once).
- **Depends on it.** A2, A3, K3.

### K7. Supported-version policy

- **Question.** How long are Playwright minors and Node lines supported?
- **Options.** (1) Playwright: last 6 minors; Node: active LTS lines;
  (2) latest only.
- **Recommendation.** 1.
- **Depends on it.** A5, K1.

### K8. CI summary for consumers

- **Question.** Does flowreel help consumers show changed frames on a pull
  request (report step 11)?
- **Options.** (1) `flowreel publish --compare <dir>` writes a Markdown summary
  of changed frames for `$GITHUB_STEP_SUMMARY`; (2) also an HTML diff page as an
  artifact.
- **Recommendation.** 1, then 2.
- **Depends on it.** B8, H3.

---

## L. Repository hygiene and project docs

### L1. Branch protection and required checks

- **Question.** Which rules protect `main`?
- **Options.** A ruleset on `main`: pull request required (or direct pushes by
  the owner allowed while solo), required checks (lint, typecheck, unit,
  self-test, pack smoke), no force push, linear history; signed commits or not;
  tag protection for `v*` (only the owner may create them).
- **Recommendation.** PR + required checks + no force push + `v*` tag ruleset;
  the owner applies them (the agent changes no settings).
- **Depends on it.** K1.

### L2. Dependency updates

- **Question.** Dependabot or Renovate?
- **Options.** (1) Dependabot (built in; npm + github-actions weekly, grouped);
  (2) Renovate (more control, an app to install).
- **Recommendation.** 1.

### L3. CODEOWNERS

- **Question.** Add CODEOWNERS?
- **Options.** (1) the owner for everything; (2) none while solo.
- **Recommendation.** 1 (it also guards the release workflow file).

### L4. Contribution model

- **Question.** How do outside contributions work?
- **Options.** (1) DCO sign-off; (2) a CLA (lets LatentSpace relicense later);
  (3) neither (Apache-2.0 section 5 covers inbound contributions).
- **Recommendation.** 3, plus a Code of Conduct (Contributor Covenant 2.1) and
  `SECURITY.md` with GitHub private vulnerability reporting.

### L5. flowreel's own documentation

- **Question.** README only, or a docs site (dogfooding the player)?
- **Options.** (1) README + `docs/` Markdown in the repo; (2) a VitePress site on
  GitHub Pages showing flows recorded from the fixture app.
- **Recommendation.** 1 for 0.1, 2 after the player exists.

### L6. NOTICE and file headers

- **Question.** What does `NOTICE` say, and do files carry SPDX headers?
- **Options.** (1) NOTICE: "Copyright LatentSpace Labs GmbH. Portions extracted
  from markoto (commit df0aa694)." + SPDX `Apache-2.0` header per source file;
  (2) NOTICE only.
- **Recommendation.** 1.

### L7. Issue and PR templates, discussions

- **Question.** Templates, labels, Discussions on or off?
- **Recommendation.** Bug and feature issue forms, a short PR template,
  Discussions off.

---

## M. Leftovers from the coupling points

### M1. markoto-only pieces that stay out

`EditorPage`, the `editor` fixture (`flow.ts:982-1072`), `requireLiveAi`
(`:1086-1095`), the ephemeral stack, the tour capture. **Question:** agree they
stay in markoto? Recommendation: yes.

### M2. Logging

`console.log` lines prefixed `[flow]` and a timing line per flow
(`flow.ts:707, 934-937`). **Question:** keep printing, a `quiet` option, or route
through Playwright's `testInfo.attach`/annotations? Recommendation: `quiet`
option + timing as a test annotation.

### M3. Manifest fields beyond markoto's

Candidates: caption locale and catalog key, attempt number (C6), flowreel
version, capture time (churns manifests, B10), browser name. **Question:** which
go in v3? Recommendation: flowreel version and caption keys only.

### M4. Browsers

markoto records Chromium only. **Question:** support recording in Firefox
(WebKit does not launch on Fedora)? Recommendation: Chromium only in 0.x, others
best effort.

### M5. Video and traces

markoto records no video (`playwright.config.ts:74`). **Question:** keep frames
only, or add an optional video/GIF export? Recommendation: frames only.

---

## Summary: which decisions block the first line of real code

Answers needed before writing the recorder (in this order):

1. **A1** one package or several
2. **A3** ESM + compiled output
3. **A5** peer and optional dependencies
4. **A7** build tool and TypeScript version
5. **A11** configuration (file vs code vs Playwright options)
6. **D1** how the `flow` fixture is obtained
7. **B1** raw output directory
8. **B2** directory layout and naming
9. **B9** manifest format and versioning
10. **B11** flow identity
11. **C1** pass sentinel

Answers needed before the publisher: **B3** (where published frames live),
**H2**, **H4**. Before the player: **I1**. Everything else can be answered as
the code grows; the recommended defaults keep markoto-compatible behaviour
until then.

Count: 94 decisions (A 11, B 13, C 7, D 13, E 4, F 4, G 3, H 6, I 9, J 4, K 8,
L 7, M 5).

One conflict to resolve first: the owner decided that only the release
workflow publishes, but npm cannot configure a trusted publisher for a package
that does not exist yet. Either the owner publishes a placeholder (`0.0.0`) by
hand once, or the first release uses a short-lived granular token stored as a
repository secret and removed afterwards (see A2, K3, K6).

## Decided during the build

Choices the lead made while building 0.1.0-next.0 where decided points were
silent or met; one line of reasoning each.

| Topic                             | Choice                                                                                                                                             | Why                                                                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Option fixture name               | `use: { flowOptions }`, not the package name                                                                                                       | D2 keeps `flow`; a neutral key keeps a rename to one list (RENAME.md, owner reconsidered the name twice)   |
| Name in one place                 | `src/name.ts` holds name, config base name, output dir, mask attribute, global and env prefixes; `test/rename.test.ts` keeps RENAME.md complete    | cheap scripted rename                                                                                      |
| Callout targets (C7, D5)          | refs take `target` (selector or locator); a missing **or ambiguous** target fails; `optional: true` per callout                                    | Playwright's own strictness instead of markoto's `.first()`; "opt-out per call" from C7                    |
| Ids in paths (B10, D8)            | `idPatterns` apply in the publisher's comparison only; the address bar shows the real path                                                         | D8 "settles B10 option 1" (normalise at publish, not at capture)                                           |
| Query strings (G2)                | dropped from the address bar unless on `queryAllowlist` (default empty)                                                                            | G2 recommendation                                                                                          |
| Duplicate ids (B11)               | per-project claim files under `<outputDir>/.runs/<runId>/`; the run id is set in the runner process and inherited by workers                       | workers are separate processes; a claim is the only cross-worker check without a reporter                  |
| Retries (C6)                      | attempt number goes into `.passed` (`{"retry":n}`), not the manifest; the publisher lists retried passes as flaky                                  | M3 keeps manifests free of per-run churn                                                                   |
| Manifest extras (M3, B9)          | `generator` (`flowreel@version`), caption keys, `theme`, `form`, `touch`, `actors`                                                                 | M3 recommendation plus B7's declared axes                                                                  |
| Viewports (B6)                    | `flowProjects()` carries markoto's sizes and its four variants as defaults; `DEFAULT_VIEWPORTS` exported                                           | owner chose markoto's sizes as defaults                                                                    |
| Config loading (A11)              | `jiti` (regular dependency) loads `flowreel.config.{ts,mts,js,mjs}` in recorder and CLI, nearest from the Playwright config's directory or the cwd | one loader for Node and Bun; Playwright's transform does not cover files imported from `node_modules` code |
| Publish directory (B3, H)         | default `flowreel-published/`; mirror copies exactly, `--git-friendly` uses markoto's pixel rule                                                   | B3 "neutral directory", B8 "rule only in git-friendly mode"                                                |
| `index.json` title                | title of the first variant in sort order                                                                                                           | deterministic file, no churn                                                                               |
| Exit codes (H5)                   | also 1 for a passed variant with an invalid manifest (last good kept); 2 for usage/config errors                                                   | an unreadable pass is a bug, not a pass                                                                    |
| Captions (E1)                     | a plain string in a several-locale suite fails always, not only under CI                                                                           | E1 says keys are "required" there                                                                          |
| a11y (F3)                         | failures are thrown at teardown listing every frame, so frames and `a11y.json` are still written; an expired entry fails like the violation        | full report in one run                                                                                     |
| Teardown checks                   | signals and a11y are also checked for `test.fail()` tests; `.passed` only for expected passes                                                      | otherwise a late signal could never be the expected failure                                                |
| `spawn` (D7)                      | inherits viewport, colour scheme, touch, locale, baseURL, scale; no default clipboard permissions                                                  | markoto's clipboard grant is Chromium-only; callers pass `permissions`                                     |
| Signal plugins (C2)               | duplicate plugin names and `expectSignal` with an unknown name throw                                                                               | typos would silently expect nothing                                                                        |
| Peers (A5)                        | `vue`, `vitepress`, `nuxt` optional peers are added with their subpaths, not before                                                                | the brief: exports only for what exists                                                                    |
| Release triggers (K3)             | `release.yml` on `vX.Y.Z` only (and skips any tag with `-`); `prerelease.yml` on `v*-*`                                                            | the pre-release tag must never reach npm                                                                   |
| Version                           | `0.1.0-next.0` for the first GitHub pre-release                                                                                                    | K4 0.x, K6 tarball until npm is set up                                                                     |
| Player shape (A3, I1)             | `<FlowPlayer>` written with render functions and shipped compiled (A3 option 1), not as an SFC (option 4)                                          | works in any Vue 3 host, no SFC compiler in the package build, `tsc` stays the only build tool (A7)        |
| Player loading (I4)               | lazy fetch on scroll-in; the server-rendered first frame is deferred                                                                               | the placeholder renders server-side; a static first frame needs the manifest at build time                 |
| Player variants (I5)              | theme flips before form factor, then the fallback locale; form factor from the player's own width (640 px)                                         | markoto's order; I5 option 2                                                                               |
| Player theme                      | the player's own colours follow the theme of the frames it shows (`.flowreel-player--dark`)                                                        | a dark frame in a light card looks broken; hosts override the variables                                    |
| URL sync (I6)                     | opt-in prop `syncUrl`, `history.replaceState`                                                                                                      | I6 recommendation, no router dependency                                                                    |
| Autoplay (I3)                     | offered only with `autoplay` > 0, never starts by itself, never under reduced motion                                                               | I3 recommendation                                                                                          |
| Strip, gallery, Nuxt (I7, I9, J2) | not in 0.1.0-next.0, on the README roadmap                                                                                                         | I7/I9 "later"; J2 after the PubliSearch pilot shows what the module needs                                  |
| Vue tests                         | mounted with `createApp` in happy-dom, without `@vue/test-utils`                                                                                   | its dependency chain carried moderate advisories (minimatch via editorconfig)                              |
