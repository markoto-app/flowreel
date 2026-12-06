// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Which docs pages embed which flows. Built-in syntaxes: Nuxt Content MDC
// `::flow{id="…"}` and the components `<Flow id="…">` / `<FlowPlayer id="…">`;
// projects add their own regexes (capture group 1 = the flow id).

import fs from 'node:fs/promises'
import path from 'node:path'

export const BUILTIN_EMBED_PATTERNS: readonly RegExp[] = [
  /::flow\{[^}]*\bid="([^"]+)"/g,
  /<(?:Flow|FlowPlayer)\b[^>]*?(?<![:\w-])id=["']([^"']+)["']/g
]

/** Every flow id a source embeds, in order of appearance (duplicates kept). */
export function embeddedIds(text: string, extra: readonly RegExp[] = []): string[] {
  const found: { index: number; id: string }[] = []
  for (const pattern of [...BUILTIN_EMBED_PATTERNS, ...extra]) {
    const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`)
    for (const m of text.matchAll(re)) {
      if (m[1]) found.push({ index: m.index, id: m[1] })
    }
  }
  return found.sort((a, b) => a.index - b.index).map(f => f.id)
}

export interface EmbedIndex {
  /** Flow id → docs route of the first page (sorted by path) that embeds it. */
  routes: Map<string, string>
  /** Every (file, id) pair, for messages. */
  embeds: { file: string; id: string }[]
}

/** Build the index from (relative path, text) pairs. */
export function buildEmbedIndex(
  files: readonly { path: string; text: string }[],
  route: (relPath: string) => string,
  extra: readonly RegExp[] = []
): EmbedIndex {
  const routes = new Map<string, string>()
  const embeds: { file: string; id: string }[] = []
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    for (const id of embeddedIds(file.text, extra)) {
      embeds.push({ file: file.path, id })
      if (!routes.has(id)) routes.set(id, route(file.path))
    }
  }
  return { routes, embeds }
}

/** Read every source file with one of `extensions` under `dir` (missing dir: none). */
export async function scanDocs(docs: {
  dir: string
  extensions: readonly string[]
  patterns: readonly RegExp[]
  route: (relPath: string) => string
}): Promise<EmbedIndex> {
  const names = await fs.readdir(docs.dir, { recursive: true }).catch(() => [] as string[])
  const files: { path: string; text: string }[] = []
  for (const rel of names) {
    const posix = rel.replaceAll('\\', '/')
    if (posix.split('/').some(part => part === 'node_modules' || part.startsWith('.'))) continue
    if (!docs.extensions.some(ext => posix.endsWith(ext))) continue
    const stat = await fs.stat(path.join(docs.dir, rel))
    if (!stat.isFile()) continue
    files.push({ path: posix, text: await fs.readFile(path.join(docs.dir, rel), 'utf8') })
  }
  return buildEmbedIndex(files, docs.route, docs.patterns)
}
