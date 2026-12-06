# Design notes

The choices behind flowreel 0.1, in short. Details live in the code and its tests.

- **One package, subpath exports** (`flowreel/playwright`, `/publish`, `/player`, `/vue`,
  `/vitepress`). ESM only, compiled with plain `tsc`; optional parts are optional peers.
- **Nothing app-specific.** Failure signals are plugins a project registers; two ship
  with flowreel (uncaught page errors, 5xx from configured origins). Toasts, download
  viewers and framework UI kits stay in the consuming app.
- **Recorded output** goes to `flowreel-output/` (never committed), laid out as
  `<flow>/<locale>/<variant>/NN.webp` with a `manifest.json` (schema version 3) and a
  `.passed` sentinel. Frames are lossless WebP by default.
- **Publishing is neutral.** `flowreel publish` mirrors the latest green run into a
  directory; what serves it (a docs image, a commit, object storage) is the project's
  choice. `--git-friendly` replaces a frame only when it differs visibly.
- **A flow's identity** is the slug of its test title unless an explicit id is set;
  duplicates fail the run.
- **Clicks record two frames** (approach and outcome), enforced by types. A highlight
  or annotation target that is not found fails the flow unless marked optional.
- **Captions** are plain strings in a single-locale suite and keys with a source text
  when a suite records several locales; catalogs are flat JSON per locale.
- **Accessibility** checks (axe) are opt-in, run on outcome frames, and fail the flow
  by default, with an allowlist whose entries carry a reason and an expiry date.
- **Privacy.** Masking by option or `data-flowreel-mask`; query strings leave the
  address bar unless allow-listed; no telemetry, ever.
- **TypeScript 6.0.x** until `typescript-eslint` supports 7 (see `dependabot.yml`).
