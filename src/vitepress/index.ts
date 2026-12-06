// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// `flowreel/vitepress`: registers <FlowPlayer> in a VitePress theme, with the
// page's language, its title and VitePress's dark mode passed in. In
// `.vitepress/theme/index.ts`:
//
//   import DefaultTheme from 'vitepress/theme'
//   import { useData } from 'vitepress'
//   import { enhanceAppWithFlowPlayer } from 'flowreel/vitepress'
//   import 'flowreel/vue/style.css'
//   export default {
//     extends: DefaultTheme,
//     enhanceApp({ app }) {
//       enhanceAppWithFlowPlayer(app, { useData, base: '/flows', routes: { 'save-a-form': '/guide/saving' } })
//     }
//   }
//
// and in Markdown: <FlowPlayer id="save-a-form" />
//
// The theme hands `useData` in instead of this module importing `vitepress`:
// VitePress's server build loads dependencies from node_modules with Node,
// where the `vitepress` import resolves to VitePress's Node API, which has no
// `useData`. Without a `vitepress` import the module loads anywhere and the
// site needs no `vite.ssr.noExternal` entry (test/vitepress.test.ts holds the
// import graph to `vue` alone).

import { defineComponent, h, type App, type Component, type Ref } from 'vue'
import { resolveLocale, type PlayerStrings } from '../player/core.js'
import { FlowPlayer } from '../vue/FlowPlayer.js'

/** The part of VitePress's `useData()` the player reads. */
export interface VitePressData {
  lang: Readonly<Ref<string>>
  isDark: Readonly<Ref<boolean>>
  /** The page; its `title` names the player (the `title` option). */
  page: Readonly<Ref<{ title: string }>>
}

export interface VitePressFlowOptions {
  /** VitePress's `useData` (`import { useData } from 'vitepress'` in the theme). */
  useData: () => VitePressData
  /** URL base of the published flows (default `/flows`). */
  base?: string
  /** Host of the address bar for frames that recorded none (frames carry their own host since 0.1.0-next.1). */
  host?: string
  /** Locale used when the page's language has no frames. */
  fallbackLocale?: string
  /** Viewport width (CSS px) from which desktop frames are chosen (default 640). */
  formBreakpoint?: number
  /** "Try next" targets: flow id → page route; or a function of the flow id and the page's language (`lang`, e.g. `de-CH`). */
  routes?: Record<string, string> | ((slug: string, locale: string) => string | null)
  /**
   * Overrides of the built-in player strings, per locale (`de-CH`, `de`, `fr`, …;
   * the page's `lang` matched exactly, then by language) or for all.
   */
  strings?: Partial<PlayerStrings> | Record<string, Partial<PlayerStrings>>
  /**
   * The player's accessible name (and its placeholder's title): `page` (default)
   * the page's title from `useData`; `flow` the manifest's flow title, in the
   * frames' locale. A `title` attribute on one embed wins over both.
   */
  title?: 'page' | 'flow'
  /** Component name to register (default `FlowPlayer`). */
  name?: string
}

const isPerLanguage = (s: VitePressFlowOptions['strings']): s is Record<string, Partial<PlayerStrings>> =>
  s !== undefined && Object.values(s).every(v => typeof v === 'object')

/**
 * A component wrapping FlowPlayer with VitePress's language, page title and dark mode. The
 * page's `lang` (`de-CH`) is the player's locale; frames published as `de`
 * serve it (exact match, then the primary language subtag, then `fallbackLocale`).
 */
export function createVitePressFlowPlayer(options: VitePressFlowOptions): Component {
  if (typeof options.useData !== 'function') {
    throw new TypeError("flowreel/vitepress: pass VitePress's useData (import { useData } from 'vitepress')")
  }
  const resolve = (slug: string, locale: string): string | null => {
    const routes = options.routes
    if (!routes) return null
    return typeof routes === 'function' ? routes(slug, locale) : (routes[slug] ?? null)
  }
  return defineComponent({
    name: 'VitePressFlowPlayer',
    inheritAttrs: false,
    setup(_props, { attrs, slots }) {
      const { lang, isDark, page } = options.useData()
      return () => {
        const locale = lang.value || 'en'
        // Per locale: the page's full `lang` (`de-CH`), else its language (`de`).
        const perLocale = isPerLanguage(options.strings) ? options.strings : null
        const key = perLocale ? resolveLocale(Object.keys(perLocale), locale) : null
        const strings = perLocale ? (key ? perLocale[key] : undefined) : options.strings
        const pageTitle = (options.title ?? 'page') === 'page' ? page.value.title : ''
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
            ...(options.formBreakpoint ? { formBreakpoint: options.formBreakpoint } : {}),
            ...(strings ? { strings } : {}),
            ...(pageTitle ? { title: pageTitle } : {}),
            ...attrs
          },
          slots
        )
      }
    }
  })
}

/** Register the player for every page of the site. */
export function enhanceAppWithFlowPlayer(app: App, options: VitePressFlowOptions): void {
  app.component(options.name ?? 'FlowPlayer', createVitePressFlowPlayer(options))
}
