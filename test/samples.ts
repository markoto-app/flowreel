// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import type { Manifest } from '../src/manifest/schema.js'

export function sampleManifest(): Manifest {
  return {
    version: 3,
    generator: 'test',
    title: 'Share a document',
    slug: 'share',
    locale: 'de',
    variant: 'light-desktop',
    theme: 'light',
    form: 'desktop',
    viewport: { w: 1280, h: 800 },
    entries: [
      { kind: 'chapter', text: 'Teilen', level: 2 },
      { kind: 'approach', caption: 'Auf Teilen klicken', file: '01.webp', cursor: { x: 640, y: 400 }, path: '/d/1' },
      {
        kind: 'outcome',
        caption: 'Der Link ist kopiert.',
        file: '02.webp',
        cursor: null,
        path: '/d/1',
        highlights: [{ label: 'Link', x: 128, y: 80, w: 640, h: 400 }]
      },
      { kind: 'narration', text: 'Fertig.', file: '02.webp', cursor: null, path: '/d/1' }
    ],
    next: { slug: 'comment', why: 'Kommentieren lernen.' }
  }
}
