// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
// Ported from markoto (tests/unit/flowFailureSignals.test.ts); toasts became a custom plugin.
import { describe, expect, it } from 'vitest'
import {
  classifySignals,
  defaultErrorCode,
  isWatchedUrl,
  matchesSignal,
  type ProviderOutage,
  type Signal,
  type SignalExpectations
} from '../src/playwright/signals.js'

// A declared live-provider outage skips the flow, and ONLY that outage does.

const IMAGE_OUTAGE: ProviderOutage = {
  path: /^\/api\/docs\/[^/]+\/images\/generate$/,
  codes: ['ai/image-provider-unavailable'],
  tolerate: [{ plugin: 'error-toast', match: /image provider is not available/i }],
  reason: 'the image provider is unavailable'
}

const withOutage: SignalExpectations = { expected: [], outages: [IMAGE_OUTAGE] }
const none: SignalExpectations = { expected: [], outages: [] }

function serverError(over: Partial<Signal> = {}): Signal {
  const s: Signal = {
    plugin: 'server-error',
    actor: 'primary',
    status: 502,
    path: '/api/docs/abc123/images/generate',
    code: 'ai/image-provider-unavailable',
    message: '',
    subject: '',
    ...over
  }
  s.message = `${String(s.status)} on POST ${s.path ?? ''}${s.code ? ` (${s.code})` : ''}`
  s.subject = s.path ?? ''
  return s
}

const toast = (text: string): Signal => ({
  plugin: 'error-toast',
  actor: 'primary',
  message: `"${text}"`,
  subject: text
})

describe('classifySignals', () => {
  it('passes a flow without signals', () => {
    expect(classifySignals([], withOutage)).toEqual({ failures: [], outage: null })
  })

  it('reports a declared outage (502 / 503 / 504 with the code) as an outage, not a failure', () => {
    for (const status of [502, 503, 504]) {
      const verdict = classifySignals([serverError({ status }), serverError({ status })], withOutage)
      expect(verdict.failures).toEqual([])
      expect(verdict.outage).toBe(IMAGE_OUTAGE)
    }
  })

  it('fails the same 502 when the flow declared no outage', () => {
    const verdict = classifySignals([serverError()], none)
    expect(verdict.outage).toBeNull()
    expect(verdict.failures).toEqual([
      'server-error [primary]: 502 on POST /api/docs/abc123/images/generate (ai/image-provider-unavailable)'
    ])
  })

  it('fails a 500, another code, no code, or another route', () => {
    for (const e of [
      serverError({ status: 500 }),
      serverError({ code: 'ai/image-failed' }),
      serverError({ code: null }),
      serverError({ path: '/api/docs/abc123/pdf' })
    ]) {
      const verdict = classifySignals([e], withOutage)
      expect(verdict.failures, JSON.stringify(e)).toHaveLength(1)
      expect(verdict.outage).toBeNull()
    }
  })

  it('fails when an outage comes with any other failure signal', () => {
    const verdict = classifySignals(
      [serverError(), serverError({ status: 500, path: '/api/x', code: 'internal' })],
      withOutage
    )
    expect(verdict.failures).toEqual(['server-error [primary]: 500 on POST /api/x (internal)'])
    expect(verdict.outage).toBeNull()
  })

  it("tolerates the outage's own signals only alongside the outage", () => {
    const t = toast('The image provider is not available right now.')
    expect(classifySignals([t, serverError()], withOutage)).toEqual({ failures: [], outage: IMAGE_OUTAGE })
    const alone = classifySignals([t], withOutage)
    expect(alone.failures).toHaveLength(1)
    expect(alone.outage).toBeNull()
  })

  it('fails an unrelated custom signal next to the outage', () => {
    const verdict = classifySignals([toast('Could not save'), serverError()], withOutage)
    expect(verdict.failures).toEqual(['error-toast [primary]: "Could not save"'])
    expect(verdict.outage).toBeNull()
  })

  it('lets expectSignal declare provoked signals by plugin and subject', () => {
    const verdict = classifySignals(
      [toast('Wrong password'), serverError({ status: 500, path: '/api/x', code: null })],
      {
        expected: [
          { plugin: 'error-toast', match: /wrong password/i },
          { plugin: 'server-error', match: /^\/api\/x$/ }
        ],
        outages: []
      }
    )
    expect(verdict).toEqual({ failures: [], outage: null })
  })

  it('matches an expectation only against its own plugin', () => {
    const verdict = classifySignals([toast('/api/x')], {
      expected: [{ plugin: 'server-error', match: /\/api\/x/ }],
      outages: []
    })
    expect(verdict.failures).toHaveLength(1)
  })

  it('accepts a predicate and a bare plugin name', () => {
    const s = serverError({ status: 500 })
    expect(
      classifySignals([s], { expected: [{ plugin: 'server-error', match: x => x.status === 500 }], outages: [] })
        .failures
    ).toEqual([])
    expect(classifySignals([s], { expected: [{ plugin: 'server-error' }], outages: [] }).failures).toEqual([])
  })

  it('is not fooled by a global regex keeping lastIndex', () => {
    const re = /api/g
    const signals = [serverError({ status: 500, path: '/api/a' }), serverError({ status: 500, path: '/api/b' })]
    expect(
      classifySignals(signals, { expected: [{ plugin: 'server-error', match: re }], outages: [] }).failures
    ).toEqual([])
  })
})

describe('defaultErrorCode', () => {
  it('reads the code of an app error body', () => {
    expect(defaultErrorCode({ statusCode: 502, data: { code: 'ai/image-provider-unavailable' } })).toBe(
      'ai/image-provider-unavailable'
    )
    expect(defaultErrorCode({ code: 'x/y' })).toBe('x/y')
  })

  it('is null for anything else', () => {
    for (const body of [null, undefined, 'text', 42, {}, { data: null }, { data: { code: 7 } }]) {
      expect(defaultErrorCode(body)).toBeNull()
    }
  })
})

describe('isWatchedUrl', () => {
  it('matches origins exactly and patterns anywhere', () => {
    expect(isWatchedUrl('http://127.0.0.1:4000/api', ['http://127.0.0.1:4000/'])).toBe(true)
    expect(isWatchedUrl('http://127.0.0.1:4001/api', ['http://127.0.0.1:4000'])).toBe(false)
    expect(isWatchedUrl('https://api.example.org/v1/x', [/^https:\/\/api\.example\.org\//])).toBe(true)
    expect(isWatchedUrl('not a url', ['http://127.0.0.1:4000'])).toBe(false)
  })
})

describe('expectSignal matching', () => {
  const failed = serverError({ status: 500, path: '/api/save', code: null, method: 'POST' })

  it('a RegExp tests the subject: the request path for server errors, without origin or query', () => {
    expect(matchesSignal(/^\/api\/save$/, failed)).toBe(true)
    expect(matchesSignal(/http/, failed)).toBe(false)
  })

  it('an object can require method and status besides the subject', () => {
    expect(matchesSignal({ subject: '/api/save', method: 'post', status: 500 }, failed)).toBe(true)
    expect(matchesSignal({ subject: /save/, status: [502, 503] }, failed)).toBe(false)
    expect(matchesSignal({ method: 'GET' }, failed)).toBe(false)
    expect(matchesSignal({ status: 500 }, toast('Saved?'))).toBe(false)
  })

  it('declares only the matching request as expected', () => {
    const verdict = classifySignals([failed, serverError({ status: 500, path: '/api/save', method: 'GET' })], {
      expected: [{ plugin: 'server-error', match: { subject: '/api/save', method: 'POST' } }],
      outages: []
    })
    expect(verdict.failures).toHaveLength(1)
    expect(verdict.failures[0]).toContain('/api/save')
  })
})
