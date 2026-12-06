// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  c,
  createCaptionResolver,
  interpolate,
  isCI,
  readCatalog,
  resolveFlowTitle,
  titleKeyOf,
  type CaptionResolverOptions
} from '../src/core/captions.js'

function resolver(over: Partial<CaptionResolverOptions> = {}) {
  const warnings: string[] = []
  const resolve = createCaptionResolver({
    locale: 'fr',
    sourceLocale: 'de',
    locales: ['de', 'fr'],
    catalog: { 'publish.click': 'Cliquez sur {button}' },
    strict: false,
    warn: m => warnings.push(m),
    ...over
  })
  return { resolve, warnings }
}

describe('captions', () => {
  it('plain strings pass through in a single-locale suite', () => {
    const { resolve } = resolver({ locale: 'de', locales: ['de'] })
    expect(resolve('Klicken')).toEqual({ text: 'Klicken' })
  })

  it('a plain string fails when the suite records several locales', () => {
    const { resolve } = resolver()
    expect(() => resolve('Klicken')).toThrow(/plain string.*2 locales/)
  })

  it('the source locale uses the source text, with parameters', () => {
    const { resolve } = resolver({ locale: 'de' })
    expect(resolve(c('publish.click', 'Klicken Sie auf {button}', { button: 'Veröffentlichen' }))).toEqual({
      text: 'Klicken Sie auf Veröffentlichen',
      key: 'publish.click'
    })
  })

  it('another locale uses its catalog', () => {
    const { resolve } = resolver()
    expect(resolve(c('publish.click', 'Klicken Sie auf {button}', { button: 'Publier' })).text).toBe(
      'Cliquez sur Publier'
    )
  })

  it('a missing translation falls back to the source text and warns once', () => {
    const { resolve, warnings } = resolver()
    expect(resolve(c('missing.key', 'Quelle')).text).toBe('Quelle')
    resolve(c('missing.key', 'Quelle'))
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('missing.key')
  })

  it('a missing translation fails when strict (CI)', () => {
    const { resolve } = resolver({ strict: true })
    expect(() => resolve(c('missing.key', 'Quelle'))).toThrow(/no fr translation/)
  })

  it('rejects keys with spaces or slashes', () => {
    expect(() => c('a b', 'x')).toThrow()
    expect(() => c('a/b', 'x')).toThrow()
  })

  it('interpolates only known placeholders', () => {
    expect(interpolate('{a} and {b}', { a: 1 })).toBe('1 and {b}')
  })

  it('reads flat catalogs and refuses nested ones', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'captions-'))
    try {
      await writeFile(path.join(dir, 'fr.json'), '{"a": "b"}')
      await writeFile(path.join(dir, 'it.json'), '{"a": {"b": "c"}}')
      expect(readCatalog(dir, 'fr')).toEqual({ a: 'b' })
      expect(readCatalog(dir, 'rm')).toEqual({})
      expect(() => readCatalog(dir, 'it')).toThrow(/not a string/)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('detects CI from the CI variable', () => {
    expect(isCI({ CI: 'true' })).toBe(true)
    expect(isCI({ CI: '1' })).toBe(true)
    expect(isCI({ CI: 'false' })).toBe(false)
    expect(isCI({ CI: '0' })).toBe(false)
    expect(isCI({})).toBe(false)
  })

  it('a flow title passes through the catalog under the flow key, else the test title', () => {
    expect(titleKeyOf('title.{id}', 'share-a-document')).toBe('title.share-a-document')
    const catalog = { 'title.share-a-document': 'Partager un document' }
    expect(
      resolveFlowTitle({ id: 'share-a-document', testTitle: 'Share a document', titleKey: 'title.{id}', catalog })
    ).toEqual({
      title: 'Partager un document',
      titleKey: 'title.share-a-document'
    })
    expect(resolveFlowTitle({ id: 'other', testTitle: 'Other', titleKey: 'title.{id}', catalog })).toEqual({
      title: 'Other'
    })
    expect(
      resolveFlowTitle({ id: 'share-a-document', testTitle: 'Share a document', titleKey: null, catalog })
    ).toEqual({
      title: 'Share a document'
    })
  })

  it('refuses a title key template without {id} or with characters a key may not hold', () => {
    expect(() => titleKeyOf('title', 'a')).toThrow(/\{id\}/)
    expect(() => titleKeyOf('title/{id}', 'a')).toThrow(/may only hold/)
  })
})
