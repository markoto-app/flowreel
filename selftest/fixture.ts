// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// The self-test's `test`: Playwright's test with the fixture app as baseURL,
// extended by withFlow exactly as a consuming project would, plus one custom
// failure-signal plugin (an app-specific error banner).

import { test as base } from '@playwright/test'
import { defineSignal, withFlow } from 'flowreel/playwright'
import { startFixtureApp, type FixtureApp } from './server.js'

const bannersSeen = new WeakMap<object, Set<string>>()

/** The fixture app's own failure signal: a visible `.error-banner`, reported once per text. */
export const errorBanner = defineSignal({
  name: 'error-banner',
  install: () => undefined,
  check: async ({ page, report }) => {
    const seen = bannersSeen.get(page) ?? new Set<string>()
    bannersSeen.set(page, seen)
    for (const text of await page.locator('.error-banner:visible').allTextContents()) {
      if (seen.has(text)) continue
      seen.add(text)
      report({ message: `banner "${text}"`, subject: text })
    }
  }
})

const withApp = base.extend<object, { app: FixtureApp }>({
  app: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const app = await startFixtureApp()
      await use(app)
      await app.close()
    },
    { scope: 'worker' }
  ],
  baseURL: async ({ app }, use) => {
    await use(app.url)
  }
})

export const test = withFlow(withApp, {
  signals: [errorBanner],
  errorCode: body =>
    body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : null,
  maskColor: '#FF00FF',
  hideSelectors: ['#never-there'],
  localStorage: { 'tour-done': '1' },
  quiet: true
})
export const expect = test.expect
