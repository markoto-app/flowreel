// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { describe, expect, it } from 'vitest'
import { asFlowIndex, asManifest } from '../src/manifest/guard.js'
import { FlowIndexSchema, ManifestSchema } from '../src/manifest/schema.js'

// The player's hand-written guard and the zod schema must agree on what is a
// manifest; every sample is checked by both.

const valid = {
  version: 3,
  generator: 'flowreel@0.1.0',
  title: 'Publish a widget',
  slug: 'publish-a-widget',
  suite: 'console',
  locale: 'de',
  variant: 'light-desktop',
  theme: 'light',
  form: 'desktop',
  viewport: { w: 1280, h: 800 },
  actors: ['visitor'],
  entries: [
    { kind: 'chapter', text: 'Start', level: 2 },
    { kind: 'narration', text: 'Hello', file: '01.webp', cursor: null, path: '/' },
    {
      kind: 'approach',
      caption: 'Click',
      captionKey: 'a.b',
      file: '02.webp',
      cursor: { x: 1, y: 2 },
      path: '/x',
      host: 'console.example.ch',
      annotations: [{ label: 'here', kind: 'arrow', x: 1, y: 2, w: 3, h: 4 }]
    },
    {
      kind: 'outcome',
      caption: 'Done',
      file: '03.webp',
      cursor: null,
      path: '/x',
      hero: true,
      actor: 'visitor',
      highlights: [{ label: 'l', x: 0, y: 0, w: 1, h: 1 }]
    }
  ],
  next: { slug: 'other', why: 'Because' }
}

const clone = (): Record<string, unknown> => structuredClone(valid)

const invalid: [string, (m: Record<string, unknown>) => void][] = [
  ['version 2', m => (m.version = 2)],
  ['no title', m => delete m.title],
  ['zero viewport', m => (m.viewport = { w: 0, h: 800 })],
  ['unknown entry kind', m => (m.entries = [{ kind: 'video', file: '01.webp', cursor: null, path: '/' }])],
  ['chapter level 4', m => (m.entries = [{ kind: 'chapter', text: 'x', level: 4 }])],
  [
    'frame file outside the naming scheme',
    m => (m.entries = [{ kind: 'narration', text: 'x', file: '../x.webp', cursor: null, path: '/' }])
  ],
  ['bad cursor', m => (m.entries = [{ kind: 'narration', text: 'x', file: '01.webp', cursor: { x: 'a' }, path: '/' }])],
  [
    'highlight without label',
    m =>
      (m.entries = [
        {
          kind: 'outcome',
          caption: 'x',
          file: '01.webp',
          cursor: null,
          path: '/',
          highlights: [{ x: 1, y: 1, w: 1, h: 1 }]
        }
      ])
  ],
  ['next without why', m => (m.next = { slug: 'x' })],
  [
    'host not a string',
    m => (m.entries = [{ kind: 'narration', text: 'x', file: '01.webp', cursor: null, path: '/', host: 3 }])
  ],
  ['entries not an array', m => (m.entries = {})]
]

describe('manifest guard and schema agree', () => {
  it('accept a valid manifest', () => {
    expect(ManifestSchema.safeParse(valid).success).toBe(true)
    expect(asManifest(valid)).toEqual(valid)
  })

  it.each(invalid)('both refuse: %s', (_name, mutate) => {
    const m = clone()
    mutate(m)
    expect(ManifestSchema.safeParse(m).success).toBe(false)
    expect(asManifest(m)).toBeNull()
  })

  it('refuse non-objects', () => {
    for (const v of [null, 3, 'x', []]) expect(asManifest(v)).toBeNull()
  })
})

describe('flow index', () => {
  it('guard and schema agree', () => {
    const index = {
      version: 1,
      slug: 'a',
      suite: 'site',
      title: 'A',
      variants: [{ locale: 'de', variant: 'light-desktop', theme: 'light' }]
    }
    expect(FlowIndexSchema.safeParse(index).success).toBe(true)
    expect(asFlowIndex(index)).toEqual(index)
    expect(asFlowIndex({ ...index, version: 2 })).toBeNull()
    expect(asFlowIndex({ ...index, variants: [{ locale: 'de' }] })).toBeNull()
  })
})
