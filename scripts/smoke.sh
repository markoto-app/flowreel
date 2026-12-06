#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# Install the packed tarball into a fresh project (npm or bun) and record a flow.
#   scripts/smoke.sh <npm|bun> <path/to/flowreel-x.y.z.tgz> [playwright-version]
set -euo pipefail
pm=${1:?usage: smoke.sh <npm|bun> <tarball> [playwright-version]}
tarball=$(realpath "${2:?tarball}")
pw=${3:-$(node -p "require('./node_modules/@playwright/test/package.json').version")}
repo=$(pwd)
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
cp smoke/playwright.config.ts smoke/smoke.spec.ts smoke/flowreel.config.mjs "$dir/"
cd "$dir"
cat > package.json <<JSON
{ "name": "smoke", "private": true, "type": "module",
  "dependencies": { "flowreel": "file:$tarball", "@playwright/test": "$pw", "vue": "^3.5.0" } }
JSON
if [ "$pm" = bun ]; then
  bun install
  run=(bunx)
else
  npm install --no-audit --no-fund
  run=(npx)
fi
if [ -n "${SMOKE_INSTALL_BROWSERS:-}" ]; then "${run[@]}" playwright install --with-deps chromium; fi
"${run[@]}" playwright test
test -f flows-raw/press-the-button/en/light-desktop/.passed
test -f flows-raw/press-the-button/en/light-desktop/01.webp
"${run[@]}" flowreel publish --all
test -f flows-published/press-the-button/index.json
# Every browser-side entry resolves and loads from the installed package.
node --input-type=module -e "const p = await import('flowreel/player'); const v = await import('flowreel/vue'); if (!p.resolveVariant || !v.FlowPlayer) process.exit(1)"
test -f node_modules/flowreel/dist/vue/style.css
echo "smoke ($pm, @playwright/test $pw): ok"
cd "$repo"
