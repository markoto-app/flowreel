// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { defineConfig } from 'flowreel'

export default defineConfig({
  outputDir: '.output',
  locales: ['en', 'de'],
  captions: { dir: 'captions', sourceLocale: 'en' },
  queryAllowlist: ['id'],
  idPatterns: [{ pattern: /id=[a-z0-9]+/g, replacement: 'id=<id>' }],
  docs: { dir: 'docs', routePrefix: '/guide/' },
  publish: { dir: '.published', gitFriendly: true }
})
