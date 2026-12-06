// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// A small structural check of a manifest for browser code: it refuses an
// unknown version and anything the player could not render, without pulling
// zod into a reader's bundle. test/guard.test.ts runs it against the zod
// schema on the same samples so the two cannot drift apart unnoticed.

import type { FlowEntry, FlowIndex, Manifest } from './schema.js'

const KINDS = new Set(['chapter', 'narration', 'approach', 'outcome'])

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isString = (v: unknown): v is string => typeof v === 'string'
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function isBox(v: unknown): boolean {
  return isObject(v) && isString(v.label) && isNumber(v.x) && isNumber(v.y) && isNumber(v.w) && isNumber(v.h)
}

function isCursor(v: unknown): boolean {
  return v === null || (isObject(v) && isNumber(v.x) && isNumber(v.y))
}

function isEntry(v: unknown): v is FlowEntry {
  if (!isObject(v) || !isString(v.kind) || !KINDS.has(v.kind)) return false
  if (v.kind === 'chapter') return isString(v.text) && (v.level === 2 || v.level === 3)
  if (!isString(v.file) || !/^\d{2,}\.(webp|png|avif)$/.test(v.file) || !isString(v.path) || !isCursor(v.cursor))
    return false
  if (v.actor !== undefined && !isString(v.actor)) return false
  if (v.host !== undefined && !isString(v.host)) return false
  if (v.kind === 'narration') return isString(v.text)
  if (!isString(v.caption)) return false
  for (const key of ['annotations', 'highlights'] as const) {
    const list = v[key]
    if (list !== undefined && !(Array.isArray(list) && list.every(isBox))) return false
  }
  return true
}

/** The manifest when `value` is a renderable version-3 manifest, otherwise null. */
export function asManifest(value: unknown): Manifest | null {
  if (!isObject(value) || value.version !== 3) return null
  if (!isString(value.title) || !isString(value.slug) || !isString(value.locale) || !isString(value.variant))
    return null
  const vp = value.viewport
  if (!isObject(vp) || !isNumber(vp.w) || !isNumber(vp.h) || vp.w <= 0 || vp.h <= 0) return null
  if (!Array.isArray(value.entries) || !value.entries.every(isEntry)) return null
  if (value.next !== undefined && !(isObject(value.next) && isString(value.next.slug) && isString(value.next.why))) {
    return null
  }
  return value as Manifest
}

/** The flow index when `value` is a version-1 index, otherwise null. */
export function asFlowIndex(value: unknown): FlowIndex | null {
  if (!isObject(value) || value.version !== 1 || !isString(value.slug) || !isString(value.title)) return null
  if (!Array.isArray(value.variants)) return null
  const ok = value.variants.every(v => isObject(v) && isString(v.locale) && isString(v.variant))
  return ok ? (value as FlowIndex) : null
}
