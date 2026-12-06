// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// `flowreel/vitepress`: registers <FlowPlayer> in a VitePress theme, with the
// page's language and VitePress's dark mode passed in. In
// `.vitepress/theme/index.ts`:
//
//   import DefaultTheme from 'vitepress/theme'
//   import { enhanceAppWithFlowPlayer } from 'flowreel/vitepress'
//   import 'flowreel/vue/style.css'
//   export default {
//     extends: DefaultTheme,
//     enhanceApp({ app }) {
//       enhanceAppWithFlowPlayer(app, { base: '/flows', routes: { 'save-a-form': '/guide/saving' } })
//     }
//   }
//
// and in Markdown: <FlowPlayer id="save-a-form" />

import { useData } from 'vitepress'
import { defineComponent, h, type App, type Component } from 'vue'
import type { PlayerStrings } from '../player/core.js'
import { FlowPlayer } from '../vue/FlowPlayer.js'

export interface VitePressFlowOptions {
  /** URL base of the published flows (default `/flows`). */
  base?: string
  /** Host label of the fake address bar. */
  host?: string
  /** Locale used when the page's language has no frames. */
  fallbackLocale?: string
  /** "Try next" targets: flow id → page route; or a function. */
  routes?: Record<string, string> | ((slug: string) => string | null)
  /** Overrides of the built-in player strings, per language (`de`, `fr`, …) or for all. */
  strings?: Partial<PlayerStrings> | Record<string, Partial<PlayerStrings>>
  /** Component name to register (default `FlowPlayer`). */
  name?: string
}

const isPerLanguage = (s: VitePressFlowOptions['strings']): s is Record<string, Partial<PlayerStrings>> =>
  s !== undefined && Object.values(s).every(v => typeof v === 'object')

/** A component wrapping FlowPlayer with VitePress's language and dark mode. */
export function createVitePressFlowPlayer(options: VitePressFlowOptions = {}): Component {
  const resolve = (slug: string): string | null => {
    const routes = options.routes
    if (!routes) return null
    return typeof routes === 'function' ? routes(slug) : (routes[slug] ?? null)
  }
  return defineComponent({
    name: 'VitePressFlowPlayer',
    inheritAttrs: false,
    setup(_props, { attrs, slots }) {
      const { lang, isDark } = useData()
      return () => {
        const locale = lang.value || 'en'
        const language = locale.split('-')[0] ?? locale
        const strings = isPerLanguage(options.strings) ? options.strings[language] : options.strings
        // FlowPlayer's props are typed; `attrs` passes the page's own (id, title, …) through unchecked.
        return h(
          FlowPlayer as Component,
          {
            base: options.base ?? '/flows',
            host: options.host ?? '',
            locale,
            theme: isDark.value ? 'dark' : 'light',
            linkResolver: resolve,
            ...(options.fallbackLocale ? { fallbackLocale: options.fallbackLocale } : {}),
            ...(strings ? { strings } : {}),
            ...attrs
          },
          slots
        )
      }
    }
  })
}

/** Register the player for every page of the site. */
export function enhanceAppWithFlowPlayer(app: App, options: VitePressFlowOptions = {}): void {
  app.component(options.name ?? 'FlowPlayer', createVitePressFlowPlayer(options))
}
