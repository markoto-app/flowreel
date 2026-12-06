// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// Copying a passed variant into the published directory, in two modes:
//
// - mirror (default): the published variant becomes an exact copy of the run.
//   A frame whose bytes are identical (same content hash) is left alone and
//   counted as unchanged, so a republish of the same run rewrites nothing.
// - git-friendly: for frames committed to git. The browser never paints two
//   runs byte for byte alike (anti-aliasing, a pulsing dot, a shimmer), and a
//   lossless WebP of a frame that looks the same still gets new bytes, so
//   republishing everything grows history by megabytes per run. A new frame
//   replaces the published one only when it looks different, and a manifest
//   is rewritten only when it changed beyond the run's random ids.

import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { normalizeIds, type IdPattern } from '../core/address.js'
import { DEFAULT_TOLERANCE, type FrameTolerance } from '../core/config.js'

export { DEFAULT_TOLERANCE }

type Raw = { data: Buffer; width: number; height: number }

async function decode(file: string): Promise<Raw> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}

/**
 * Whether two images differ visibly. Both are decoded to RGBA; a pixel differs
 * when any channel (alpha included) moves by more than `channelDelta`; the
 * frames differ when some `tile`×`tile` square holds at least `pixelsPerTile`
 * differing pixels, or the sizes differ. Squares are counted on four grids
 * shifted by half a tile, so a glyph straddling a tile border lands whole in one.
 *
 * markoto measured the defaults on 300 pairs of release screenshots of the same
 * screens: anti-aliasing stays below the channel delta, animations put at most
 * 18 differing pixels into one square, real changes 26 to 200+ (a changed word
 * or digit, a moved progress bar, an icon). test/frames.test.ts pins the cases.
 */
export async function framesDiffer(
  fileA: string,
  fileB: string,
  tolerance: FrameTolerance = DEFAULT_TOLERANCE
): Promise<boolean> {
  const [a, b] = await Promise.all([decode(fileA), decode(fileB)])
  if (a.width !== b.width || a.height !== b.height) return true
  const half = Math.floor(tolerance.tile / 2)
  const grids = [
    [0, 0],
    [half, 0],
    [0, half],
    [half, half]
  ] as const
  const tilesPerRow = Math.ceil((a.width + half) / tolerance.tile)
  const counts = grids.map(() => new Map<number, number>())
  for (let pixel = 0; pixel < a.width * a.height; pixel++) {
    if (pixelDelta(a.data, b.data, pixel * 4) <= tolerance.channelDelta) continue
    const x = pixel % a.width
    const y = Math.floor(pixel / a.width)
    for (const [g, [dx, dy]] of grids.entries()) {
      const tile = Math.floor((y + dy) / tolerance.tile) * tilesPerRow + Math.floor((x + dx) / tolerance.tile)
      const grid = counts[g]
      if (!grid) continue
      const count = (grid.get(tile) ?? 0) + 1
      if (count >= tolerance.pixelsPerTile) return true
      grid.set(tile, count)
    }
  }
  return false
}

/** Largest channel difference (RGBA) of the pixel at `offset`. */
function pixelDelta(a: Buffer, b: Buffer, offset: number): number {
  let delta = 0
  for (let channel = 0; channel < 4; channel++) {
    delta = Math.max(delta, Math.abs((a[offset + channel] ?? 0) - (b[offset + channel] ?? 0)))
  }
  return delta
}

/** A manifest's text with the run's random ids replaced (the configured id patterns). */
export function manifestKey(text: string, patterns: readonly IdPattern[]): string {
  return normalizeIds(text, patterns)
}

export interface SyncStats {
  /** Frames whose published bytes are identical to the run's (same content hash); not rewritten. */
  unchanged: number
  /** Git-friendly only: frames with new bytes that look the same; the published bytes stay. */
  kept: number
  replaced: number
  added: number
  removed: number
  /** Manifests (and a11y reports) written because their content changed or is new. */
  manifestsWritten: number
}

export const emptyStats = (): SyncStats => ({
  unchanged: 0,
  kept: 0,
  replaced: 0,
  added: 0,
  removed: 0,
  manifestsWritten: 0
})

export function addStats(into: SyncStats, from: SyncStats): void {
  into.unchanged += from.unchanged
  into.kept += from.kept
  into.replaced += from.replaced
  into.added += from.added
  into.removed += from.removed
  into.manifestsWritten += from.manifestsWritten
}

export const isFrame = (name: string): boolean => /\.(webp|png|avif)$/.test(name)

/** Files besides frames that travel with a variant. */
export const DATA_FILES = ['manifest.json', 'a11y.json'] as const

async function listFiles(dir: string): Promise<string[]> {
  return fs.readdir(dir, { withFileTypes: true }).then(
    entries => entries.filter(e => e.isFile() && !e.name.startsWith('.')).map(e => e.name),
    () => []
  )
}

/** SHA-256 of a file's bytes. */
export async function contentHash(file: string): Promise<string> {
  return createHash('sha256')
    .update(await fs.readFile(file))
    .digest('hex')
}

export interface SyncOptions {
  gitFriendly: boolean
  tolerance?: FrameTolerance
  idPatterns?: readonly IdPattern[]
}

/**
 * Make `dstDir` show what `srcDir` shows: new frames added, frames the run no
 * longer has removed, byte-identical frames left alone; changed frames replaced (git-friendly: only visibly
 * changed ones, the rest keep their published bytes); data files rewritten
 * when they changed (git-friendly: beyond the run's random ids).
 */
export async function syncVariant(srcDir: string, dstDir: string, options: SyncOptions): Promise<SyncStats> {
  const stats = emptyStats()
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE
  const patterns = options.idPatterns ?? []
  await fs.mkdir(dstDir, { recursive: true })
  const srcFiles = await listFiles(srcDir)
  const srcFrames = srcFiles.filter(isFrame)
  const dstFiles = await listFiles(dstDir)

  for (const name of srcFrames) {
    const src = path.join(srcDir, name)
    const dst = path.join(dstDir, name)
    if (!dstFiles.includes(name)) {
      await fs.copyFile(src, dst)
      stats.added++
    } else if ((await contentHash(src)) === (await contentHash(dst))) {
      stats.unchanged++
    } else if (!options.gitFriendly || (await framesDiffer(src, dst, tolerance))) {
      await fs.copyFile(src, dst)
      stats.replaced++
    } else {
      stats.kept++
    }
  }
  for (const name of dstFiles) {
    if (srcFiles.includes(name)) continue
    await fs.rm(path.join(dstDir, name))
    if (isFrame(name)) stats.removed++
  }

  for (const name of DATA_FILES) {
    const next = await fs.readFile(path.join(srcDir, name), 'utf8').catch(() => null)
    if (next === null) continue
    const current = await fs.readFile(path.join(dstDir, name), 'utf8').catch(() => null)
    const same =
      current !== null &&
      (options.gitFriendly ? manifestKey(current, patterns) === manifestKey(next, patterns) : current === next)
    if (!same) {
      await fs.writeFile(path.join(dstDir, name), next)
      if (name === 'manifest.json') stats.manifestsWritten++
    }
  }
  return stats
}

/** Frames under `dir`, counted (for a removed variant or flow). */
export async function countFrames(dir: string): Promise<number> {
  const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])
  return entries.filter(e => e.isFile() && isFrame(e.name)).length
}
