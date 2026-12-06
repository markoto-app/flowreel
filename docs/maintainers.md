# Maintainers: one-time setup the owner does

Agents changed no repository or organisation settings. These steps need the
owner's accounts and are not done yet.

## GitHub repository settings

1. **Ruleset on `main`**: require a pull request (or allow the owner to bypass
   while solo), require the CI checks `Lint, format, schema, workflows`,
   `Typecheck`, `Unit tests (Node 22)`, `Unit tests (Node 24)`,
   `Unit tests (Node 26)`, `Playwright self-test (Chromium)` and the three
   `Packed tarball …` jobs; block force pushes and deletion; linear history.
2. **Tag ruleset for `v*`**: only the owner may create, update or delete tags
   matching `v*` (release tags trigger publishing).
3. **Environment `npm`**: Settings → Environments → New environment `npm`;
   required reviewer: the owner; deployment tags: `v*`. The release workflow
   runs in it.
4. **Private vulnerability reporting**: Settings → Security → enable (SECURITY.md
   points to it).
5. Discussions stay off; GitHub Pages is not used yet.

## npm

Trusted publishing can only be configured for a package that exists.

1. Claim the name once by hand with a placeholder, from an empty directory:

   ```bash
   mkdir flowreel-placeholder && cd flowreel-placeholder
   npm init -y && npm pkg set name=flowreel version=0.0.0 description="Placeholder; see https://github.com/markoto-app/flowreel"
   npm publish --access public
   ```

2. On npmjs.com → package `flowreel` → Settings → Trusted publishing → GitHub
   Actions: organisation `markoto-app`, repository `flowreel`, workflow
   `release.yml`, environment `npm`. A new configuration expires if it is not
   used within two days, so do this right before the first release.
3. Then set "Publishing access" to require two-factor authentication and
   disallow tokens.

## Releasing

1. Update `CHANGELOG.md`, set `version` in `package.json` (e.g. `0.1.0`), merge.
2. Push the tag `v0.1.0` from `main`. `release.yml` waits for the `npm`
   environment approval, runs the checks and `npm publish` with provenance.
3. Pre-release tags (`v0.2.0-next.0`) run `prerelease.yml` instead: the packed
   tarball is attached to a GitHub pre-release, nothing goes to npm.
