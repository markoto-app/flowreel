// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { c } from 'flowreel/playwright'
import { test } from '../fixture.js'

// Two tests that end on the same flow id: the first claims it, the second fails
// instead of overwriting its frames. Tests in one file run in order on one worker.

test('Identity first owner', { annotation: { type: 'flow', description: 'shared-id' } }, async ({ flow, page }) => {
  await page.goto('/details')
  await flow.shot(c('s.shot', 'Shot'))
})

// test.fail(...) as a declaration: the failure happens in the fixture, before the body runs.
test.fail(
  'Identity second owner',
  { annotation: { type: 'flow', description: 'shared-id' } },
  async ({ flow, page }) => {
    await page.goto('/details')
    await flow.shot(c('s.shot', 'Shot'))
  }
)
