# Contributing

Thanks for helping. flowreel is small and maintained by one person, so short,
focused pull requests are easiest to review.

## Setup

Node >= 22.14 and npm (the repository's package manager).

```bash
npm ci
npx playwright install chromium
npm run lint && npm run typecheck && npm test   # fast checks
npm run build && npm run selftest               # records the fixture app's flows and verifies the output
```

`npm run format` applies Prettier. `npm run schema` regenerates
`schema/*.schema.json` after a change to `src/manifest/schema.ts` (CI fails on a
stale schema).

## Rules of the code

- TypeScript strict, ESM only, no runtime dependency without a reason.
- Nothing app-specific: failure signals, page preparation and docs syntaxes are
  options or plugins, never built in for one framework.
- Tests state rules. A test that would still pass with the rule removed is not
  a test of that rule.
- Every source file starts with the SPDX header
  (`SPDX-License-Identifier: Apache-2.0`).
- Commit messages: `Area: summary`, at most 72 characters.

## Licence of contributions

By contributing you agree that your contribution is licensed under the Apache
License 2.0 (section 5 of the licence). No CLA, no sign-off needed.

## Conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
