// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { describe, expect, it } from 'vitest'
import { addressBarPath, frameAddress, normalizeIds } from '../src/core/address.js'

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

describe('frameAddress', () => {
  const idPatterns = [{ pattern: /\/a\/[A-Za-z0-9_-]{16,}/g, replacement: '/a/<id>' }]

  it('stores the path with ids normalised, as the player shows it', () => {
    expect(
      frameAddress('http://127.0.0.1:4173/a/Xy3_kq9Z0aBcDeFgHi?q=hund&t=1', { idPatterns, queryAllowlist: ['q'] })
    ).toEqual({
      host: '127.0.0.1:4173',
      path: '/a/<id>?q=hund'
    })
  })

  it('maps the recorded host to a display host, by host:port or hostname', () => {
    const displayHosts = { '127.0.0.1:4173': 'publisearch.ch', localhost: 'console.publisearch.ch' }
    expect(frameAddress('http://127.0.0.1:4173/', { displayHosts }).host).toBe('publisearch.ch')
    expect(frameAddress('http://localhost:3410/o/zh', { displayHosts }).host).toBe('console.publisearch.ch')
    expect(frameAddress('http://127.0.0.1:9999/', { displayHosts }).host).toBe('127.0.0.1:9999')
  })

  it('a mapping function can hide a host (null) or keep it (undefined)', () => {
    const displayHosts = (host: string) => (host.startsWith('hidden') ? null : undefined)
    expect(frameAddress('http://hidden.localhost/x', { displayHosts }).host).toBeNull()
    expect(frameAddress('http://shown.localhost/x', { displayHosts }).host).toBe('shown.localhost')
  })

  it('strict: an unmapped host fails with a message naming it, a mapped or hidden one passes', () => {
    const displayHosts = { '127.0.0.1:4173': 'app.example' }
    expect(frameAddress('http://127.0.0.1:4173/', { displayHosts, strictHosts: true }).host).toBe('app.example')
    expect(() => frameAddress('http://127.0.0.1:9999/x', { displayHosts, strictHosts: true })).toThrow(
      /no display host for "127\.0\.0\.1:9999".*displayHostsStrict/
    )
    const fn = (host: string) => (host === 'hidden.localhost' ? null : undefined)
    expect(frameAddress('http://hidden.localhost/', { displayHosts: fn, strictHosts: true }).host).toBeNull()
    expect(() => frameAddress('http://other.localhost/', { displayHosts: fn, strictHosts: true })).toThrow(
      /other\.localhost/
    )
    expect(() => frameAddress('http://127.0.0.1:1/', { strictHosts: true })).toThrow(/no display host/)
    // Pages without a host (about:blank) have nothing to map.
    expect(frameAddress('about:blank', { strictHosts: true })).toEqual({ host: null, path: '/' })
  })

  it('has no host for non-http pages', () => {
    expect(frameAddress('about:blank')).toEqual({ host: null, path: '/' })
  })
})
