// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { c } from 'flowreel/playwright'
import { test } from '../fixture.js'

const base = { locale: 'en', variant: 'a11y', theme: 'light', form: 'desktop' } as const
const allow = (expires: string) => ({
  ...base,
  a11y: {
    allowlist: [{ rule: 'color-contrast', target: '#faint', reason: 'fixture page, contrast on purpose', expires }]
  }
})

test('A11y clean page passes', async ({ flow, page }) => {
  await page.goto('/details')
  await flow.shot(c('a.clean', 'A page without violations'))
})

test('A11y contrast violation fails', async ({ flow, page }) => {
  test.fail()
  await page.goto('/contrast')
  await flow.shot(c('a.faint', 'Faint text'))
})

test.describe('with a live allowlist entry', () => {
  test.use({ flowOptions: allow('2999-12-31') })
  test('A11y contrast violation allowed', async ({ flow, page }) => {
    await page.goto('/contrast')
    await flow.shot(c('a.faint', 'Faint text'))
  })
})

test.describe('with an expired allowlist entry', () => {
  test.use({ flowOptions: allow('2020-01-01') })
  test('A11y contrast allowlist expired', async ({ flow, page }) => {
    test.fail()
    await page.goto('/contrast')
    await flow.shot(c('a.faint', 'Faint text'))
  })
})
