// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_TOLERANCE, findConfigFile, loadConfig, resolveConfig } from '../src/core/config.js'
import { CONFIG_BASENAME, DEFAULT_OUTPUT_DIR } from '../src/name.js'

describe('config', () => {
  it('resolves defaults relative to the root', () => {
    const c = resolveConfig({}, '/repo')
    expect(c.outputDir).toBe(path.resolve('/repo', DEFAULT_OUTPUT_DIR))
    expect(c.publish.gitFriendly).toBe(false)
    expect(c.publish.tolerance).toEqual(DEFAULT_TOLERANCE)
    expect(c.publish.embeddedOnly).toBe(false)
    expect(c.queryAllowlist).toEqual([])
  })

  it('publishes embedded flows only by default once docs are configured', () => {
    expect(resolveConfig({ docs: { dir: 'docs' } }, '/repo').publish.embeddedOnly).toBe(true)
    expect(
      resolveConfig({ docs: { dir: 'docs' }, publish: { embeddedOnly: false } }, '/repo').publish.embeddedOnly
    ).toBe(false)
  })

  it('several locales need captions, and the source locale must be one of them', () => {
    expect(() => resolveConfig({ locales: ['de', 'fr'] }, '/r')).toThrow(/needs `captions`/)
    expect(() => resolveConfig({ locales: ['de', 'fr'], captions: { dir: 'c', sourceLocale: 'en' } }, '/r')).toThrow(
      /sourceLocale/
    )
  })

  it('finds and loads a TypeScript config file from a subdirectory', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'cfg-'))
    try {
      await mkdir(path.join(dir, 'e2e', 'deep'), { recursive: true })
      const file = path.join(dir, `${CONFIG_BASENAME}.ts`)
      await writeFile(file, "const outputDir: string = 'out/raw'\nexport default { outputDir, locales: ['de'] }\n")
      expect(findConfigFile(path.join(dir, 'e2e', 'deep'))).toBe(file)
      const config = await loadConfig({ cwd: path.join(dir, 'e2e', 'deep') })
      expect(config.file).toBe(file)
      expect(config.outputDir).toBe(path.join(dir, 'out', 'raw'))
      expect(config.locales).toEqual(['de'])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('displayHostsStrict defaults to off', () => {
    expect(resolveConfig({}, '/r').displayHostsStrict).toBe(false)
    expect(resolveConfig({ displayHostsStrict: true }, '/r').displayHostsStrict).toBe(true)
  })
})
