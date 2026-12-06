// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { defineConfig } from '@playwright/test'
import { flowProjects, type FlowProjectOptions } from 'flowreel/playwright'

const CI = Boolean(process.env.CI)

export default defineConfig<FlowProjectOptions>({
  testDir: './flows',
  outputDir: './.test-results',
  fullyParallel: false,
  workers: CI ? 2 : 4,
  retries: 0,
  forbidOnly: CI,
  reporter: [
    ['list'],
    ['json', { outputFile: '.test-results/report.json' }],
    ...(CI ? [['github'] as ['github']] : [])
  ],
  use: { trace: 'retain-on-failure' },
  projects: [
    // The documentation flows: two locales × two variants.
    ...flowProjects({
      locales: ['en', 'de'],
      variants: [
        { theme: 'light', form: 'desktop' },
        { theme: 'dark', form: 'mobile' }
      ],
      project: { testMatch: /docs\.spec\.ts/ }
    }),
    // Failure signals, identity, targets and what a frame records: one variant is enough.
    ...flowProjects({
      locales: ['en'],
      variants: [{ name: 'signals', theme: 'light', form: 'desktop' }],
      project: { testMatch: /(signals|identity|recording)\.spec\.ts/ }
    }),
    // The opt-in accessibility check.
    ...flowProjects({
      locales: ['en'],
      variants: [{ name: 'a11y', theme: 'light', form: 'desktop' }],
      use: { flowOptions: { a11y: {} } },
      project: { testMatch: /a11y\.spec\.ts/ }
    })
  ]
})
