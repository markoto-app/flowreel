// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { describe, expect, it } from 'vitest'
import { addressBarPath, normalizeIds } from '../src/core/address.js'

describe('addressBarPath', () => {
  it('shows the path and drops the query by default (it can carry tokens)', () => {
    expect(addressBarPath('http://127.0.0.1:4000/a/b?token=secret&tab=2#x')).toBe('/a/b')
  })

  it('keeps only allow-listed query parameters, in their order', () => {
    expect(addressBarPath('http://h/s?q=hund&token=x&page=2', ['page', 'q'])).toBe('/s?q=hund&page=2')
  })

  it('shows / for non-http pages and garbage', () => {
    expect(addressBarPath('about:blank')).toBe('/')
    expect(addressBarPath('data:text/html,hi')).toBe('/')
    expect(addressBarPath('nonsense')).toBe('/')
  })
})

describe('normalizeIds', () => {
  it('replaces every match of every pattern', () => {
    expect(
      normalizeIds('/d/AbCdEf12/x/d/ZyXw9876', [{ pattern: /\/d\/[A-Za-z0-9]{6,}/, replacement: '/d/<id>' }])
    ).toBe('/d/<id>/x/d/<id>')
  })
})
