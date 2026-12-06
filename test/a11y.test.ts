// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { describe, expect, it } from 'vitest'
import { applyAllowlist, type A11yAllowEntry, type A11yViolation } from '../src/playwright/a11y.js'

const contrast: A11yViolation = {
  rule: 'color-contrast',
  impact: 'serious',
  help: 'Elements must meet minimum color contrast ratio thresholds',
  helpUrl: 'https://dequeuniversity.com/rules/axe/4.10/color-contrast',
  nodes: [{ target: '#faint' }, { target: '.footer a' }]
}
const entry = (over: Partial<A11yAllowEntry> = {}): A11yAllowEntry => ({
  rule: 'color-contrast',
  reason: 'brand colour, redesign pending',
  expires: '2027-01-31',
  ...over
})

describe('applyAllowlist', () => {
  it('fails every violation without an allowlist', () => {
    expect(applyAllowlist([contrast], [], 'f', '2026-12-06').failing).toEqual([contrast])
  })

  it('a live entry covers the rule', () => {
    expect(applyAllowlist([contrast], [entry()], 'f', '2026-12-06')).toEqual({ failing: [], expired: [] })
  })

  it('the expiry day itself still counts, the day after fails and names the entry', () => {
    expect(applyAllowlist([contrast], [entry()], 'f', '2027-01-31').failing).toEqual([])
    const after = applyAllowlist([contrast], [entry()], 'f', '2027-02-01')
    expect(after.failing).toEqual([contrast])
    expect(after.expired).toEqual([entry()])
  })

  it('a target entry covers only matching nodes', () => {
    const verdict = applyAllowlist([contrast], [entry({ target: '#faint' })], 'f', '2026-12-06')
    expect(verdict.failing).toEqual([{ ...contrast, nodes: [{ target: '.footer a' }] }])
  })

  it('a flow entry covers only that flow', () => {
    expect(applyAllowlist([contrast], [entry({ flow: 'other' })], 'f', '2026-12-06').failing).toHaveLength(1)
    expect(applyAllowlist([contrast], [entry({ flow: 'f' })], 'f', '2026-12-06').failing).toHaveLength(0)
  })

  it('refuses entries without reason or with a malformed date', () => {
    expect(() => applyAllowlist([], [entry({ reason: ' ' })], 'f', '2026-12-06')).toThrow(/reason/)
    expect(() => applyAllowlist([], [entry({ expires: '31.01.2027' })], 'f', '2026-12-06')).toThrow(/YYYY-MM-DD/)
  })
})
