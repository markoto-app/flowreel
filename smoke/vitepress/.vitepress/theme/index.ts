// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH
import DefaultTheme from 'vitepress/theme'
import { useData } from 'vitepress'
import { enhanceAppWithFlowPlayer } from 'flowreel/vitepress'
import 'flowreel/vue/style.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }: { app: Parameters<typeof enhanceAppWithFlowPlayer>[0] }) {
    enhanceAppWithFlowPlayer(app, { useData, base: '/flows' })
  }
}
