// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// File names inside a variant directory, shared by recorder and publisher.

export const MANIFEST_FILE = 'manifest.json'
/** Written next to the frames when the flow passed. Holds `{ "retry": n }`. */
export const PASSED_SENTINEL = '.passed'
/** Written next to the frames of a flow skipped for a declared provider outage. Holds the reason. */
export const PROVIDER_OUTAGE_MARKER = '.skipped-provider-unavailable'
/** Accessibility results, next to the manifest. */
export const A11Y_FILE = 'a11y.json'
/** Per-flow index the publisher writes: `<slug>/index.json`. */
export const INDEX_FILE = 'index.json'
