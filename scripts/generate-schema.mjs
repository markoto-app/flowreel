// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Generates schema/*.schema.json from the zod schemas in src/manifest/schema.ts
// (the one source). `--check` fails when the committed files are stale.

import { readFile, writeFile } from 'node:fs/promises'
import { createJiti } from 'jiti'
import * as z from 'zod'

const jiti = createJiti(import.meta.url)
const { ManifestSchema, FlowIndexSchema, MANIFEST_VERSION, INDEX_VERSION } =
  await jiti.import('../src/manifest/schema.ts')

const outputs = [
  { file: 'schema/manifest.schema.json', schema: ManifestSchema, title: `Flow manifest, version ${MANIFEST_VERSION}` },
  { file: 'schema/index.schema.json', schema: FlowIndexSchema, title: `Flow index, version ${INDEX_VERSION}` }
]

const check = process.argv.includes('--check')
let stale = false
for (const { file, schema, title } of outputs) {
  const json = { title, ...z.toJSONSchema(schema, { target: 'draft-2020-12' }) }
  const text = `${JSON.stringify(json, null, 2)}\n`
  const current = await readFile(new URL(`../${file}`, import.meta.url), 'utf8').catch(() => null)
  if (check) {
    if (current !== text) {
      console.error(`${file} is stale: run npm run schema`)
      stale = true
    }
  } else if (current !== text) {
    await writeFile(new URL(`../${file}`, import.meta.url), text)
    console.log(`wrote ${file}`)
  }
}
if (stale) process.exit(1)
