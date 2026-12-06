// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Flow identity: the slug of the test title, unless the test declares an
// explicit id with the `flow` annotation:
//   test('Publish a widget', { annotation: { type: 'flow', description: 'publish-a-widget' } }, …)
// Two tests that end on the same id in one run would overwrite each other's
// frames, so every test claims its id per project; a second claim fails.

import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { TestInfo } from '@playwright/test'
import { slugify } from '../core/slug.js'
import { FlowIdSchema } from '../manifest/schema.js'
import { ENV_PREFIX } from '../name.js'

/** Annotation type that sets a flow's id explicitly. */
export const FLOW_ID_ANNOTATION = 'flow'

/** Environment variable holding the id of the current run (set once in the runner, inherited by workers). */
export const RUN_ID_ENV = `${ENV_PREFIX}RUN_ID`

/**
 * Called when this module loads. The Playwright runner loads test files (and
 * usually the config) before it starts workers, which inherit the variable,
 * so every worker of one run agrees on its id.
 */
export function ensureRunId(env: NodeJS.ProcessEnv = process.env): string {
  const id = env[RUN_ID_ENV] ?? `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`
  env[RUN_ID_ENV] = id
  return id
}

export function flowIdOf(info: Pick<TestInfo, 'title' | 'annotations'>): string {
  const explicit = info.annotations.find(a => a.type === FLOW_ID_ANNOTATION)?.description
  const id = explicit ?? slugify(info.title)
  if (!FlowIdSchema.safeParse(id).success) {
    throw new Error(
      explicit
        ? `flow id "${explicit}" must be lower-case letters, digits and single dashes`
        : `test title "${info.title}" gives no usable flow id; set one with { annotation: { type: '${FLOW_ID_ANNOTATION}', description: '<id>' } }`
    )
  }
  return id
}

/** Remove claim directories of runs older than a day (never the current one). */
async function pruneRuns(runsDir: string, current: string): Promise<void> {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000
  const names = await fs.readdir(runsDir).catch(() => [])
  for (const name of names) {
    if (name === current) continue
    const stat = await fs.stat(path.join(runsDir, name)).catch(() => null)
    if (stat && stat.mtimeMs < cutoff) await fs.rm(path.join(runsDir, name), { recursive: true, force: true })
  }
}

/**
 * Claim `id` for this test in this project and run. A retry of the same test
 * re-claims its own id; a different test with the same id throws.
 */
export async function claimFlowId(outputDir: string, project: string, id: string, owner: string): Promise<void> {
  const runId = ensureRunId()
  const runsDir = path.join(outputDir, '.runs')
  const dir = path.join(runsDir, runId, slugify(project) || 'default')
  await fs.mkdir(dir, { recursive: true })
  const file = path.join(dir, id)
  try {
    await fs.writeFile(file, owner, { flag: 'wx' })
    await pruneRuns(runsDir, runId)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    const existing = await fs.readFile(file, 'utf8')
    if (existing !== owner) {
      throw new Error(
        `duplicate flow id "${id}" in project "${project}": already used by ${existing}; ` +
          `rename one test or give it an explicit id annotation`,
        { cause: error }
      )
    }
  }
}
