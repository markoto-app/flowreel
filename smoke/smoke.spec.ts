// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Installed from the packed tarball: the published shape must work as a
// consumer uses it, with mergeTests and a TypeScript spec.
import { mergeTests, test as base } from '@playwright/test'
import { test as flowTest } from 'flowreel/playwright'

const appTest = base.extend<{ greeting: string }>({
  // eslint-disable-next-line no-empty-pattern
  greeting: async ({}, use) => {
    await use('Hello')
  }
})
const test = mergeTests(appTest, flowTest)

test('Press the button', async ({ flow, page, greeting }) => {
  await page.setContent(`<main><h1>${greeting}</h1><button onclick="this.textContent='Done'">Press</button></main>`)
  await flow.click('Press the button', page.getByRole('button'), { result: 'The button says Done.' })
  await test.expect(page.getByRole('button')).toHaveText('Done')
})
