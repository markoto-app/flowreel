// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
// Ported from markoto (tests/unit/platform/flowShots.test.ts).
import { mkdir, mkdtemp, readFile, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp, { type WebpOptions } from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { framesDiffer, manifestKey, syncVariant } from '../src/publish/frames.js'

// A frame that looks the same must keep its published bytes in git-friendly
// mode (no git churn); a frame that shows something else must be replaced.
// Synthetic frames, so the cases don't depend on the machine's fonts.

const W = 320
const H = 200
const CREAM = [244, 241, 234, 255] as const
const INK = [119, 119, 119, 255] as const // mid-grey text, the faintest the threshold is meant to catch
const MARKOTO_IDS = [{ pattern: /\/(d|w|p)\/[A-Za-z0-9_-]{6,}/g, replacement: '/$1/<id>' }]

/** A UI-like frame: cream background with rows of grey "text" strokes. */
function baseFrame(): Buffer {
  const px = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) px.set(CREAM, i * 4)
  for (let row = 20; row < H - 20; row += 24) {
    for (let x = 16; x < W - 16; x++) {
      if (x % 7 === 0 || x % 11 === 0) for (let y = row; y < row + 10; y++) px.set(INK, (y * W + x) * 4)
    }
  }
  return px
}

function setPixel(px: Buffer, x: number, y: number, rgba: readonly number[]): void {
  px.set(rgba, (y * W + x) * 4)
}

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'flowshots-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

async function webp(
  name: string,
  px: Buffer,
  options: WebpOptions = { lossless: true },
  width = W,
  height = H
): Promise<string> {
  const file = path.join(dir, name)
  await sharp(px, { raw: { width, height, channels: 4 } })
    .webp(options)
    .toFile(file)
  return file
}

describe('framesDiffer', () => {
  it('keeps an identical picture encoded to different bytes', async () => {
    const a = await webp('a.webp', baseFrame(), { lossless: true, effort: 0 })
    const b = await webp('b.webp', baseFrame(), { lossless: true, effort: 6 })
    expect(await readFile(a)).not.toEqual(await readFile(b))
    expect(await framesDiffer(a, b)).toBe(false)
  })

  it('keeps anti-aliasing noise: small shifts everywhere, a few strong pixels scattered', async () => {
    const noisy = baseFrame()
    for (let i = 0; i < W * H; i += 3) noisy[i * 4] = Math.min(255, (noisy[i * 4] ?? 0) + 20)
    for (let k = 0; k < 15; k++) setPixel(noisy, (k * 37) % W, (k * 53) % H, [0, 0, 0, 255])
    expect(await framesDiffer(await webp('a.webp', baseFrame()), await webp('b.webp', noisy))).toBe(false)
  })

  it('replaces a frame where one glyph-sized spot changed', async () => {
    const changed = baseFrame()
    for (let y = 44; y < 54; y++) for (let x = 100; x < 107; x++) if ((x + y) % 2 === 0) setPixel(changed, x, y, INK)
    expect(await framesDiffer(await webp('a.webp', baseFrame()), await webp('b.webp', changed))).toBe(true)
  })

  it('catches a glyph that straddles a tile border (shifted grids)', async () => {
    // 6×6 = 36 changed pixels centred on the corner of four 16-px tiles (x=96, y=48): no unshifted tile holds 24.
    const changed = baseFrame()
    for (let y = 45; y < 51; y++) for (let x = 93; x < 99; x++) setPixel(changed, x, y, [0, 0, 0, 255])
    expect(await framesDiffer(await webp('a.webp', baseFrame()), await webp('b.webp', changed))).toBe(true)
  })

  it('replaces a resized frame', async () => {
    const small = Buffer.alloc((W - 10) * H * 4, 0xf4)
    expect(
      await framesDiffer(await webp('a.webp', baseFrame()), await webp('b.webp', small, { lossless: true }, W - 10, H))
    ).toBe(true)
  })

  it('replaces a frame whose transparency changed', async () => {
    const faded = baseFrame()
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) faded[(y * W + x) * 4 + 3] = 128
    expect(await framesDiffer(await webp('a.webp', baseFrame()), await webp('b.webp', faded))).toBe(true)
  })
})

describe('manifestKey', () => {
  it('ignores the ids the configured patterns describe, nothing else', () => {
    expect(manifestKey('"path": "/d/NJlsbbkxNH"', MARKOTO_IDS)).toBe(
      manifestKey('"path": "/d/Xy7_kd02Ab"', MARKOTO_IDS)
    )
    expect(manifestKey('"path": "/w/abcdefgh12"', MARKOTO_IDS)).toBe(
      manifestKey('"path": "/w/zyxwvuts98"', MARKOTO_IDS)
    )
    expect(manifestKey('"caption": "Save"', MARKOTO_IDS)).not.toBe(manifestKey('"caption": "Saved"', MARKOTO_IDS))
    expect(manifestKey('"path": "/d/NJlsbbkxNH"', MARKOTO_IDS)).not.toBe(
      manifestKey('"path": "/w/NJlsbbkxNH"', MARKOTO_IDS)
    )
  })

  it('normalises nothing without patterns', () => {
    expect(manifestKey('"path": "/d/NJlsbbkxNH"', [])).not.toBe(manifestKey('"path": "/d/Xy7_kd02Ab"', []))
  })

  it('applies a pattern written without the g flag to every match', () => {
    const ids = [{ pattern: /[0-9a-f]{8}/, replacement: '<id>' }]
    expect(manifestKey('/a/deadbeef/b/cafebabe', ids)).toBe('/a/<id>/b/<id>')
  })
})

async function writeVariants(src: string, dst: string): Promise<{ committed01: Buffer }> {
  const changed = baseFrame()
  for (let y = 44; y < 54; y++) for (let x = 100; x < 120; x++) setPixel(changed, x, y, [0, 0, 0, 255])
  await mkdir(src)
  await mkdir(dst)
  const raw = { raw: { width: W, height: H, channels: 4 as const } }
  // published: 01 (same picture, other bytes), 02 (old picture), 03 (gone from the new run)
  await sharp(baseFrame(), raw).webp({ lossless: true, effort: 6 }).toFile(path.join(dst, '01.webp'))
  await sharp(baseFrame(), raw).webp({ lossless: true }).toFile(path.join(dst, '02.webp'))
  await sharp(baseFrame(), raw).webp({ lossless: true }).toFile(path.join(dst, '03.webp'))
  await writeFile(path.join(dst, 'manifest.json'), '{"path": "/d/OLDOLDOLD1", "file": "01.webp"}\n')
  // new run: 01 same picture, 02 changed, 04 new; manifest differs only in the doc id
  await sharp(baseFrame(), raw).webp({ lossless: true, effort: 0 }).toFile(path.join(src, '01.webp'))
  await sharp(changed, raw).webp({ lossless: true }).toFile(path.join(src, '02.webp'))
  await sharp(changed, raw).webp({ lossless: true }).toFile(path.join(src, '04.webp'))
  await writeFile(path.join(src, 'manifest.json'), '{"path": "/d/NEWNEWNEW2", "file": "01.webp"}\n')
  await writeFile(path.join(src, '.passed'), '{"retry":0}\n')
  return { committed01: await readFile(path.join(dst, '01.webp')) }
}

describe('syncVariant', () => {
  it('git-friendly: keeps unchanged frames byte for byte, replaces changed ones, adds new ones, removes gone ones', async () => {
    const src = path.join(dir, 'src')
    const dst = path.join(dir, 'dst')
    const { committed01 } = await writeVariants(src, dst)

    const stats = await syncVariant(src, dst, { gitFriendly: true, idPatterns: MARKOTO_IDS })

    expect(stats).toEqual({ unchanged: 0, kept: 1, replaced: 1, added: 1, removed: 1, manifestsWritten: 0 })
    expect(await readFile(path.join(dst, '01.webp'))).toEqual(committed01)
    expect(await readFile(path.join(dst, '02.webp'))).toEqual(await readFile(path.join(src, '02.webp')))
    expect((await readdir(dst)).sort()).toEqual(['01.webp', '02.webp', '04.webp', 'manifest.json'])
    expect(await readFile(path.join(dst, 'manifest.json'), 'utf8')).toContain('OLDOLDOLD1')

    // A manifest whose content changed is written.
    await writeFile(path.join(src, 'manifest.json'), '{"path": "/d/NEWNEWNEW2", "file": "02.webp"}\n')
    expect((await syncVariant(src, dst, { gitFriendly: true, idPatterns: MARKOTO_IDS })).manifestsWritten).toBe(1)
    expect(await readFile(path.join(dst, 'manifest.json'), 'utf8')).toContain('"file": "02.webp"')
  })

  it('mirror (default): the published variant becomes an exact copy, sentinel excluded', async () => {
    const src = path.join(dir, 'src')
    const dst = path.join(dir, 'dst')
    await writeVariants(src, dst)

    const stats = await syncVariant(src, dst, { gitFriendly: false })

    expect(stats).toEqual({ unchanged: 0, kept: 0, replaced: 2, added: 1, removed: 1, manifestsWritten: 1 })
    for (const name of ['01.webp', '02.webp', '04.webp', 'manifest.json']) {
      expect(await readFile(path.join(dst, name))).toEqual(await readFile(path.join(src, name)))
    }
    expect((await readdir(dst)).sort()).toEqual(['01.webp', '02.webp', '04.webp', 'manifest.json'])
  })

  it('byte-identical frames are unchanged and not rewritten, in both modes', async () => {
    const src = path.join(dir, 'src')
    const dst = path.join(dir, 'dst')
    await writeVariants(src, dst)
    expect(await syncVariant(src, dst, { gitFriendly: false })).toMatchObject({ replaced: 2, added: 1 })
    // Mark the published files with an old timestamp: a rewrite would move it.
    const old = new Date('2020-01-01T00:00:00Z')
    for (const name of await readdir(dst)) await utimes(path.join(dst, name), old, old)

    for (const gitFriendly of [false, true]) {
      const stats = await syncVariant(src, dst, { gitFriendly, idPatterns: MARKOTO_IDS })
      expect(stats, `gitFriendly ${String(gitFriendly)}`).toEqual({
        unchanged: 3,
        kept: 0,
        replaced: 0,
        added: 0,
        removed: 0,
        manifestsWritten: 0
      })
      for (const name of await readdir(dst)) expect((await stat(path.join(dst, name))).mtime).toEqual(old)
    }
  })
})
