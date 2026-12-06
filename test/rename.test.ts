// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NAME } from '../src/name.js'

// RENAME.md lists every tracked file that spells the project's name, so a
// scripted rename can be complete. This test keeps that list honest.

describe('RENAME.md', () => {
  it('lists exactly the tracked files that contain the name', () => {
    const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)
    const containing = tracked
      .filter(file => file !== 'package-lock.json' && !file.startsWith('schema/'))
      .filter(file => {
        try {
          return readFileSync(file, 'utf8').toLowerCase().includes(NAME) || file.toLowerCase().includes(NAME)
        } catch {
          return false
        }
      })
      .sort()
    const listed = [...readFileSync('RENAME.md', 'utf8').matchAll(/^- `([^`]+)`/gm)].map(m => m[1] ?? '').sort()
    expect(listed).toEqual(containing)
  })
})
