// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Named waits: the only place a fixed sleep belongs. Each helper names the
// reason a condition wait cannot replace it, so call sites say WHY they wait
// instead of carrying a bare number.

import type { Page } from '@playwright/test'

/**
 * Wait out a CSS transition or layout settle before a screenshot. No DOM state
 * says "the transition has finished": an element can be visible while it is
 * still sliding, and a screenshot taken then differs from run to run.
 */
export async function settleAnimations(page: Page, ms: number): Promise<void> {
  await page.waitForTimeout(ms)
}

/** Give an event that must NOT cause anything a chance to (wrongly) do so before asserting the absence. */
export async function waitForNothingToHappen(page: Page, ms: number): Promise<void> {
  await page.waitForTimeout(ms)
}

/** Keep a pointer (a finger, a dragged item) where it is for `ms`: long presses and drag-over need time to pass. */
export async function holdPointer(page: Page, ms: number): Promise<void> {
  await page.waitForTimeout(ms)
}

/** Let a debounced save (or similar batching) flush: polling cannot tell a flush from the next batch's start. */
export async function waitForDebounce(page: Page, ms: number): Promise<void> {
  await page.waitForTimeout(ms)
}
