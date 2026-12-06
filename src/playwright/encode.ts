// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

import sharp from 'sharp'

export interface ImageOptions {
  /** Output format (default `webp`). */
  format?: 'webp' | 'png' | 'avif'
  /** Lossless encoding for WebP/AVIF (default true). */
  lossless?: boolean
  /** Quality for lossy WebP/AVIF (default 90). */
  quality?: number
  /** Encoder effort (default 4 for WebP, sharp's default otherwise). */
  effort?: number
}

export function frameExtension(options: ImageOptions = {}): string {
  return options.format ?? 'webp'
}

/** Encode Playwright's PNG screenshot; lossless WebP by default (exact UI pixels, smaller than PNG). */
export async function encodeFrame(png: Buffer, options: ImageOptions = {}): Promise<Buffer> {
  const format = options.format ?? 'webp'
  const lossless = options.lossless ?? true
  const quality = options.quality ?? 90
  if (format === 'png') return sharp(png).png({ compressionLevel: 9 }).toBuffer()
  if (format === 'avif') {
    return sharp(png)
      .avif({ lossless, quality, ...(options.effort === undefined ? {} : { effort: options.effort }) })
      .toBuffer()
  }
  return sharp(png)
    .webp({ lossless, quality, effort: options.effort ?? 4 })
    .toBuffer()
}
