# Renaming the project

The name reached the owner's shortlist twice, so a rename is kept cheap. In code
it lives in one file, `src/name.ts`; everything else that spells it is listed
below. `test/rename.test.ts` fails when a tracked file containing the name is
missing from this list (or listed but no longer contains it), so the list stays
complete. Generated files (`package-lock.json`, `schema/*.json`) are rebuilt
(`npm install`, `npm run schema`) instead of edited.

A scripted rename (old name `flowreel`, new name `NEW`, also in upper case for
the `FLOWREEL_` environment prefix, which `src/name.ts` derives):

```bash
git ls-files -z | xargs -0 grep -lZi flowreel | grep -zv -e package-lock.json -e '^schema/' \
  | xargs -0 sed -i -e 's/flowreel/NEW/g' -e 's/Flowreel/New/g' -e 's/FLOWREEL/NEW_UPPER/g'
git mv selftest/flowreel.config.ts selftest/NEW.config.ts
git mv smoke/flowreel.config.mjs smoke/NEW.config.mjs
npm install && npm run schema && npm test
```

Outside the repository: the GitHub repository name, the npm package, the
`flowreel/...` imports and `flowreel.config.ts` of consuming projects, and the
`--flowreel-*` CSS custom properties and `data-flowreel-mask` attributes they use.

## Files

- `.github/ISSUE_TEMPLATE/bug.yml`
- `.github/ISSUE_TEMPLATE/config.yml`
- `.github/workflows/ci.yml`
- `.github/workflows/prerelease.yml`
- `.gitignore`: default output directory
- `.prettierignore`: default output directory
- `CHANGELOG.md`
- `CODE_OF_CONDUCT.md`
- `CONTRIBUTING.md`
- `NOTICE`: product name
- `README.md`: product name, install URL, imports, CLI
- `RENAME.md`: this list
- `SECURITY.md`
- `docs/design.md`
- `docs/maintainers.md`
- `package.json`: `name`, `bin`, repository URLs
- `scripts/smoke.sh`
- `selftest/fixture.ts`
- `selftest/flowreel.config.ts`: file name (config base name) and import
- `selftest/flows/a11y.spec.ts`
- `selftest/flows/docs.spec.ts`
- `selftest/flows/identity.spec.ts`
- `selftest/flows/recording.spec.ts`
- `selftest/flows/signals.spec.ts`
- `selftest/playwright.config.ts`
- `selftest/server.ts`
- `selftest/verify.mjs`
- `smoke/flowreel.config.mjs`: file name (config base name)
- `smoke/playwright.config.ts`
- `smoke/smoke.spec.ts`
- `smoke/vitepress/.vitepress/theme/index.ts`: imports and the stylesheet path
- `src/name.ts`: the runtime source: package/CLI name, config base name, output dir, mask attribute, window/global prefix, env prefix, CSS prefix
- `src/player/index.ts`: import path in a comment
- `src/vitepress/index.ts`: import paths in the usage comment
- `src/vue/index.ts`: import path in a comment
- `src/vue/style.css`: `.flowreel-*` classes (from `NAME` in FlowPlayer.ts) and `--flowreel-*` custom properties (CSS prefix)
- `test/guard.test.ts`
- `test/vitepress.test.ts`: class selectors
- `test/vue-player.test.ts`: class selectors
- `tsconfig.json`: path mapping of the self-imports
