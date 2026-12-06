// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Every place the project's name reaches the runtime goes through here, so a
// rename touches this file, package.json and the documents RENAME.md lists
// (test/rename.test.ts keeps that list complete).

/** Package and CLI name. */
export const NAME = 'flowreel'

/** Config file base name, looked up as `<base>.ts`, `.mts`, `.js`, `.mjs`. */
export const CONFIG_BASENAME = `${NAME}.config`

/** Default directory a run writes raw frames into (never committed). */
export const DEFAULT_OUTPUT_DIR = `${NAME}-output`

/** Attribute an app puts on elements that must be masked in every frame. */
export const MASK_ATTRIBUTE = `data-${NAME}-mask`

/** Prefix of the globals the recorder's init script sets on `window`. */
export const GLOBAL_PREFIX = `__${NAME}`

/** Prefix of environment variables the package reads or sets. */
export const ENV_PREFIX = `${NAME.toUpperCase()}_`

/** Prefix of the player's CSS custom properties (mirrored in the player's stylesheet). */
export const CSS_PREFIX = `--${NAME}-`
