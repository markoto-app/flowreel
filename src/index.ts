// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Root entry: the config helper and the manifest schema, shared by the
// recorder (`./playwright`) and the publisher (`./publish`).

export { defineConfig, loadConfig, resolveConfig, DEFAULT_TOLERANCE, defaultDocsRoute } from './core/config.js'
export type {
  Config,
  ResolvedConfig,
  DocsConfig,
  PublishConfig,
  CaptionsConfig,
  FrameTolerance
} from './core/config.js'
export type { IdPattern } from './core/address.js'
export { c, type Caption, type CaptionKey } from './core/captions.js'
export { slugify } from './core/slug.js'
export { VERSION } from './core/version.js'
export * from './manifest/schema.js'
export { asManifest, asFlowIndex } from './manifest/guard.js'
export { flowIndexUrl, manifestUrl, frameUrl, variantBaseUrl } from './manifest/urls.js'
