// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Flows that ended skipped because a live provider was down. The recorder
// leaves a marker with the reason in the variant directory; these helpers list
// them so a skip cannot hide a long outage.

import fs from 'node:fs/promises'
import path from 'node:path'
import { PROVIDER_OUTAGE_MARKER } from '../core/files.js'
import { escapeAnnotation } from './annotations.js'

export { PROVIDER_OUTAGE_MARKER }

export interface SkippedFlow {
  slug: string
  /** `<locale>/<variant>` */
  variant: string
  reason: string
}

/** Markdown list of the skipped flows, grouped by flow; '' when none. */
export function skippedFlowsMarkdown(skipped: readonly SkippedFlow[]): string {
  if (skipped.length === 0) return ''
  const bySlug = new Map<string, { variants: string[]; reason: string }>()
  for (const s of [...skipped].sort((a, b) => a.slug.localeCompare(b.slug) || a.variant.localeCompare(b.variant))) {
    const entry = bySlug.get(s.slug) ?? { variants: [], reason: s.reason }
    entry.variants.push(s.variant)
    bySlug.set(s.slug, entry)
  }
  const lines = [...bySlug].map(
    ([slug, { variants, reason }]) =>
      `- \`${slug}\` (${variants.length} variant${variants.length === 1 ? '' : 's'}): ${reason}`
  )
  return [
    '### Flows skipped: provider unavailable',
    '',
    'These flows could not be verified because the provider they call was down. Their published frames are unchanged.',
    '',
    ...lines
  ].join('\n')
}

/** One GitHub Actions warning annotation per skipped flow. */
export function skippedFlowsWarnings(skipped: readonly SkippedFlow[]): string[] {
  const bySlug = new Map<string, { count: number; reason: string }>()
  for (const s of [...skipped].sort((a, b) => a.slug.localeCompare(b.slug))) {
    const entry = bySlug.get(s.slug) ?? { count: 0, reason: s.reason }
    entry.count += 1
    bySlug.set(s.slug, entry)
  }
  return [...bySlug].map(
    ([slug, { count, reason }]) =>
      `::warning title=Flow skipped (provider unavailable)::${escapeAnnotation(`${slug} (${count} variant${count === 1 ? '' : 's'}): ${reason}`)}`
  )
}

const dirs = (p: string): Promise<string[]> =>
  fs.readdir(p, { withFileTypes: true }).then(
    es => es.filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name),
    () => []
  )

/** Read every `<slug>/<locale>/<variant>/<marker>` under `root`. */
export async function readSkippedFlows(root: string): Promise<SkippedFlow[]> {
  const out: SkippedFlow[] = []
  for (const slug of await dirs(root)) {
    for (const locale of await dirs(path.join(root, slug))) {
      for (const variant of await dirs(path.join(root, slug, locale))) {
        const marker = path.join(root, slug, locale, variant, PROVIDER_OUTAGE_MARKER)
        const reason = await fs.readFile(marker, 'utf8').then(
          t => t.trim(),
          () => null
        )
        if (reason !== null)
          out.push({ slug, variant: `${locale}/${variant}`, reason: reason || 'provider unavailable' })
      }
    }
  }
  return out
}

export { dirs as listDirs }
