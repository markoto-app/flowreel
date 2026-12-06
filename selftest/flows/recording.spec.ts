// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// What a frame records besides the screenshot: the settle before it (finite
// animations finish, endless ones are not waited for), the cursor contract
// and the address bar. selftest/verify.mjs reads the manifests and pixels.

import { c } from 'flowreel/playwright'
import { test } from '../fixture.js'

test('Settle waits for a transition', async ({ flow, page }) => {
  await page.goto('/animate')
  // The panel fades in over 900 ms, far beyond the 150 ms fixed delay; the
  // spinner beside it turns forever and must not hold the capture up.
  await flow.click(c('r.open', 'Click Open'), '#open', { result: c('r.opened', 'The panel is shown.') })
})

test('Cursor only after pointing', async ({ flow, page }) => {
  await page.goto('/')
  // A pointer move that is no flow action (browsers send such moves on their
  // own after layout changes, at 0,0 before anything pointed).
  await page.mouse.move(3, 3)
  await flow.shot(c('r.start', 'The start page.'))
  await flow.hover(c('r.hover', 'Hover the menu'), '#menu')
  await flow.shot(c('r.after', 'The menu is under the pointer.'))
})
