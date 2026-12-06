// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
// tsc emits no CSS: copy every stylesheet under src/ to the same place in dist/.
import { cpSync, readdirSync } from 'node:fs'
import path from 'node:path'

for (const rel of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
  if (rel.endsWith('.css')) cpSync(path.join('src', rel), path.join('dist', rel))
}
