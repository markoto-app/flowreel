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
- **Several suites, one folder.** A config may name its `suite`; each flow's `index.json`
  records who published it and a suite's `publish` touches only its own flows. `publish` and
  `check` take several configs at once so embeds resolve across suites.
- **Recorded frames are self-describing.** Each frame stores its address-bar host (after a
  display-host mapping) and its path with the run's ids normalised; the cursor is null until
  the actor's first pointer action. Before a capture the recorder waits for finite CSS
  animations to finish (bounded), so frames and axe never see a half-faded screen.
- **Projects per locale.** `flowProjects` sets each locale's browser locale and accepts
  per-locale `use`; viewport sizes and the reduced-motion preference are configurable defaults.
- **The player adapts to the reader.** Locales resolve exactly, then by primary language
  subtag (`de-CH` → `de`), then the fallback; the form factor follows the viewport
  (`matchMedia`, configurable breakpoint, SSR-safe), not the player's width; any frame can be
  enlarged in an accessible modal dialog that fits it to the viewport in both dimensions.
- **The host names the player.** An explicit `title` (in VitePress: the page title) wins over
  the manifest's; manifests carry a per-locale flow title when the caption catalog translates it.
- **Built-in strings follow typography and region.** Looked up by exact locale, then language;
  `de-CH` writes "ss"; French puts a narrow no-break space before the colon.
- **The VitePress entry imports no `vitepress`.** The theme passes `useData` in, so
  VitePress's server build can load the package from `node_modules` without `ssr.noExternal`.
- **Publishing is neutral.** `flowreel publish` mirrors the latest green run into a
  directory; what serves it (a docs image, a commit, object storage) is the project's
  choice. A byte-identical frame is never rewritten (content hash); `--git-friendly` also
  keeps a frame whose new bytes look the same.
- **Display hosts can be strict.** An unmapped host then fails the recording instead of
  publishing a test address; the config is loaded by publish/check too, so environment-derived
  hosts go in a function.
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
