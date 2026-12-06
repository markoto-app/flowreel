// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { c } from 'flowreel/playwright'
import { expect, test } from '../fixture.js'

test('Open the details page', async ({ flow, page }) => {
  await page.goto('/')
  await flow.heading(c('intro.heading', 'Find the details'))
  await flow.narrate(c('intro.narration', 'The home page lists everything in one card.'))
  await flow.type(c('name.type', 'Type your name'), '#name', 'Ada', {
    result: c('name.typed', 'Your name is filled in.'),
    annotations: [{ label: c('name.label', 'Name field'), target: '#name', kind: 'box' }]
  })
  await flow.hover(c('menu.hover', 'Hover the menu'), page.getByRole('button', { name: 'Menu' }))
  await flow.click(c('details.click', 'Click {link}', { link: 'Open details' }), '#details', {
    result: c('details.result', 'The details page opens.'),
    after: () => page.waitForURL('**/details**'),
    highlights: [{ label: c('details.status', 'Status'), target: '#status' }],
    hero: true
  })
  await expect(page.locator('#status')).toHaveText('Everything is fine.')

  const visitor = await flow.spawn('visitor')
  await visitor.page.goto('/details')
  await visitor.flow.shot(c('visitor.sees', 'A visitor sees the same details.'))
  flow.next({ slug: 'save-a-form', why: c('next.why', 'Learn how saving reports errors.') })
})

test('Save a form', { annotation: { type: 'flow', description: 'save-a-form' } }, async ({ flow, page }) => {
  flow.expectSignal('server-error', /^\/api\/fail$/)
  await page.goto('/broken-api')
  await flow.click(c('save.click', 'Click Save'), page.getByRole('button', { name: 'Save' }), {
    result: c('save.result', 'The server answers with an error, as this flow expects.'),
    after: () => expect(page.locator('#result')).toHaveText('Status 500')
  })
})
