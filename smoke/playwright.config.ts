// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import { defineConfig } from '@playwright/test'
import { flowProjects, type FlowProjectOptions } from 'flowreel/playwright'

export default defineConfig<FlowProjectOptions>({
  testDir: '.',
  outputDir: './.test-results',
  projects: flowProjects({ locales: ['en'], variants: [{ theme: 'light', form: 'desktop' }] })
})
