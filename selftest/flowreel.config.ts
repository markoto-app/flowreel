// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { defineConfig } from 'flowreel'

export default defineConfig({
  outputDir: '.output',
  locales: ['en', 'de'],
  captions: { dir: 'captions', sourceLocale: 'en' },
  queryAllowlist: ['id'],
  idPatterns: [{ pattern: /id=[a-z0-9]+/g, replacement: 'id=<id>' }],
  // The fixture app listens on 127.0.0.1 with an ephemeral port.
  displayHosts: { '127.0.0.1': 'app.example' },
  // Every page of the fixture app is on 127.0.0.1: any other host fails the recording.
  displayHostsStrict: true,
  docs: { dir: 'docs', routePrefix: '/guide/' },
  publish: { dir: '.published', gitFriendly: true }
})
