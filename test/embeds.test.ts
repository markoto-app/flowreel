// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
// Partly ported from markoto (tests/unit/seo/flowDocPages.test.ts).
import { describe, expect, it } from 'vitest'
import { defaultDocsRoute } from '../src/core/config.js'
import { buildEmbedIndex, embeddedIds } from '../src/publish/embeds.js'

describe('embeddedIds', () => {
  it('extracts MDC embeds', () => {
    expect(embeddedIds('intro\n::flow{id="quick-share" hide-title}\n::flow{hide-title id="b"}')).toEqual([
      'quick-share',
      'b'
    ])
  })

  it('extracts <Flow> and <FlowPlayer> components in document order', () => {
    const text = '<FlowPlayer id="a" />\n::flow{id="b"}\n<Flow mode="slides" id=\'c\'></Flow>'
    expect(embeddedIds(text)).toEqual(['a', 'b', 'c'])
  })

  it('ignores bound props, data-id and other components', () => {
    expect(embeddedIds('<Flow :id="dynamic" /><Flow data-id="x" /><Flowchart id="y" /><MyFlow id="z" />')).toEqual([])
  })

  it('adds project patterns (group 1 is the id)', () => {
    expect(embeddedIds('{% flow "custom-one" %}', [/\{% flow "([^"]+)" %\}/])).toEqual(['custom-one'])
  })
})

describe('defaultDocsRoute', () => {
  it('maps files to routes, index to its directory', () => {
    const route = defaultDocsRoute('/docs')
    expect(route('collaborate/comments.md')).toBe('/docs/collaborate/comments')
    expect(route('writing/index.md')).toBe('/docs/writing/')
    expect(route('index.md')).toBe('/docs/')
    expect(defaultDocsRoute()('a\\b.mdx')).toBe('/a/b')
  })
})

describe('buildEmbedIndex', () => {
  it('first page (by path) wins for a flow embedded twice', () => {
    const index = buildEmbedIndex(
      [
        { path: 'b/x.md', text: '::flow{id="f"}' },
        { path: 'a/y.md', text: '::flow{id="f"}' }
      ],
      defaultDocsRoute('/docs')
    )
    expect(index.routes.get('f')).toBe('/docs/a/y')
    expect(index.embeds).toEqual([
      { file: 'a/y.md', id: 'f' },
      { file: 'b/x.md', id: 'f' }
    ])
  })
})
