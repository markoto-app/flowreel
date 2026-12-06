// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Each rule once in each direction: the declared signal passes, the same
// signal undeclared fails the flow (test.fail: the failure is the expected
// outcome, and selftest/verify.mjs checks no `.passed` was written).

import { c } from 'flowreel/playwright'
import { expect, test } from '../fixture.js'

const save = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Save' })

test('Signal server error declared', async ({ flow, page }) => {
  flow.expectSignal('server-error', /\/api\/fail/)
  await page.goto('/broken-api')
  await flow.click(c('s.click', 'Click Save'), save(page), {
    result: c('s.done', 'Done'),
    after: () => expect(page.locator('#result')).toHaveText('Status 500')
  })
})

test('Signal server error undeclared', async ({ flow, page }) => {
  test.fail()
  await page.goto('/broken-api')
  await flow.click(c('s.click', 'Click Save'), save(page), {
    result: c('s.done', 'Done'),
    after: () => expect(page.locator('#result')).toHaveText('Status 500')
  })
})

test('Signal server error after the last frame', async ({ flow, page }) => {
  test.fail()
  await page.goto('/broken-api')
  await flow.shot(c('s.before', 'Before'))
  await save(page).click()
  await expect(page.locator('#result')).toHaveText('Status 500')
})

test('Signal page error declared', async ({ flow, page }) => {
  flow.expectSignal('page-error', /boom from the fixture app/)
  await page.goto('/throws')
  await flow.click(c('b.click', 'Click Boom'), '#boom', {
    result: c('s.done', 'Done'),
    after: () => page.waitForTimeout(100)
  })
})

test('Signal page error undeclared', async ({ flow, page }) => {
  test.fail()
  await page.goto('/throws')
  await flow.click(c('b.click', 'Click Boom'), '#boom', {
    result: c('s.done', 'Done'),
    after: () => page.waitForTimeout(100)
  })
})

test('Signal custom plugin declared', async ({ flow, page }) => {
  flow.expectSignal('error-banner', /Could not save/)
  await page.goto('/banner')
  await flow.click(c('s.click', 'Click Save'), save(page), { result: c('s.done', 'Done') })
})

test('Signal custom plugin undeclared', async ({ flow, page }) => {
  test.fail()
  await page.goto('/banner')
  await flow.click(c('s.click', 'Click Save'), save(page), { result: c('s.done', 'Done') })
})

test('Signal provider outage skips', async ({ flow, page }) => {
  flow.allowProviderOutage({
    path: /^\/api\/provider$/,
    codes: ['provider/unavailable'],
    reason: 'the fixture provider is down'
  })
  await page.goto('/outage')
  await flow.click(c('g.click', 'Click Generate'), '#generate', {
    result: c('s.done', 'Done'),
    after: () => expect(page.locator('#result')).toHaveText('Status 503')
  })
  await flow.shot(c('s.after', 'Never captured: the flow is skipped before this frame'))
})

test('Signal outage with another code fails', async ({ flow, page }) => {
  test.fail()
  flow.allowProviderOutage({ path: /^\/api\/provider$/, codes: ['other/code'], reason: 'unused' })
  await page.goto('/outage')
  await flow.click(c('g.click', 'Click Generate'), '#generate', {
    result: c('s.done', 'Done'),
    after: () => expect(page.locator('#result')).toHaveText('Status 503')
  })
})

test('Target missing fails', async ({ flow, page }) => {
  test.fail()
  await page.goto('/details')
  await flow.shot(c('s.shot', 'Shot'), { highlights: [{ label: c('s.ghost', 'Ghost'), target: '#does-not-exist' }] })
})

test('Target missing but optional passes', async ({ flow, page }) => {
  await page.goto('/details')
  await flow.shot(c('s.shot', 'Shot'), {
    highlights: [{ label: c('s.ghost', 'Ghost'), target: '#does-not-exist', optional: true }]
  })
})

test('Target ambiguous fails', async ({ flow, page }) => {
  test.fail()
  await page.goto('/details')
  await flow.shot(c('s.shot', 'Shot'), { highlights: [{ label: c('s.two', 'Two'), target: 'p' }] })
})

test('Caption plain string fails with several locales', async ({ flow, page }) => {
  test.fail()
  await page.goto('/details')
  await flow.shot('A plain string')
})
