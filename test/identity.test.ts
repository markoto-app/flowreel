// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { slugify } from '../src/core/slug.js'
import { claimFlowId, ensureRunId, flowIdOf, RUN_ID_ENV } from '../src/playwright/identity.js'

describe('flow identity', () => {
  it('slugifies titles as markoto did', () => {
    expect(slugify('Quick share')).toBe('quick-share')
    expect(slugify('  Ask the AI: draw an image!  ')).toBe('ask-the-ai-draw-an-image')
    expect(slugify('Gemeinde wählen')).toBe('gemeinde-w-hlen')
  })

  it('an explicit id annotation overrides the title', () => {
    expect(flowIdOf({ title: 'Publish a widget', annotations: [] })).toBe('publish-a-widget')
    expect(flowIdOf({ title: 'Renamed title', annotations: [{ type: 'flow', description: 'publish-a-widget' }] })).toBe(
      'publish-a-widget'
    )
  })

  it('refuses unusable ids', () => {
    expect(() => flowIdOf({ title: '!!!', annotations: [] })).toThrow(/no usable flow id/)
    expect(() => flowIdOf({ title: 'x', annotations: [{ type: 'flow', description: 'Not Valid' }] })).toThrow(
      /lower-case/
    )
  })

  it('keeps one run id per process tree', () => {
    const env: NodeJS.ProcessEnv = {}
    const id = ensureRunId(env)
    expect(env[RUN_ID_ENV]).toBe(id)
    expect(ensureRunId(env)).toBe(id)
  })

  it('a second test claiming the same id in the same project fails; a retry does not; another project may', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'claims-'))
    try {
      await claimFlowId(dir, 'de-light-desktop', 'share', 'a.spec.ts:3 "Share"')
      await claimFlowId(dir, 'de-light-desktop', 'share', 'a.spec.ts:3 "Share"')
      await claimFlowId(dir, 'de-dark-desktop', 'share', 'a.spec.ts:3 "Share"')
      await expect(claimFlowId(dir, 'de-light-desktop', 'share', 'b.spec.ts:9 "share"')).rejects.toThrow(
        /duplicate flow id "share"/
      )
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
