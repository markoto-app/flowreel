// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Programmatic API of the publisher; the CLI (`<name> publish|check|skipped`) wraps it.

export { publish, publishAnnotations, publishSummaryJson, publishSummaryMarkdown, publishedSuite } from './publish.js'
export type { PublishOptions, PublishResult, SuiteConflict, VariantRef } from './publish.js'
export { check, captionKeys, type CheckProblem, type CheckResult } from './check.js'
export {
  framesDiffer,
  manifestKey,
  syncVariant,
  emptyStats,
  addStats,
  countFrames,
  isFrame,
  DEFAULT_TOLERANCE
} from './frames.js'
export type { SyncOptions, SyncStats } from './frames.js'
export { readSkippedFlows, skippedFlowsMarkdown, skippedFlowsWarnings, type SkippedFlow } from './skips.js'
export { BUILTIN_EMBED_PATTERNS, buildEmbedIndex, embeddedIds, scanDocs, type EmbedIndex } from './embeds.js'
export { escapeAnnotation } from './annotations.js'
export { A11Y_FILE, INDEX_FILE, MANIFEST_FILE, PASSED_SENTINEL, PROVIDER_OUTAGE_MARKER } from '../core/files.js'
export { loadConfig, defineConfig } from '../core/config.js'
