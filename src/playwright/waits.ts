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

/**
 * Wait until no finite CSS animation or transition is running in any frame of
 * the page, at most `timeoutMs`. Animations that repeat forever (spinners,
 * pulsing dots) are not waited for. Resolves true when everything came to
 * rest, false on the timeout; never throws (a frame navigating away counts as
 * at rest). Finishing animations can start others (a transition chained on
 * another), so it looks again until nothing finite runs.
 */
export async function waitForAnimations(page: Page, timeoutMs: number): Promise<boolean> {
  if (timeoutMs <= 0) return true
  const results = await Promise.all(
    page.frames().map(frame =>
      frame
        .evaluate(async (timeout: number) => {
          const deadline = performance.now() + timeout
          const finite = (a: Animation): boolean => {
            if (a.playState !== 'running') return false
            const end = a.effect?.getComputedTiming().endTime
            return typeof end === 'number' && Number.isFinite(end)
          }
          for (;;) {
            const running = document.getAnimations().filter(finite)
            if (!running.length) return true
            const remaining = deadline - performance.now()
            if (remaining <= 0) return false
            await Promise.race([
              Promise.all(running.map(a => a.finished.catch(() => undefined))),
              new Promise(resolve => setTimeout(resolve, remaining))
            ])
          }
        }, timeoutMs)
        .catch(() => true)
    )
  )
  return results.every(Boolean)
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
