// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// The Vue 3 player: plain Vue (no Nuxt, no Tailwind), light DOM, styled by
// `style.css` through custom properties a host overrides. Written with render
// functions so it ships as compiled JavaScript any Vue 3 host can import.
//
// Accessibility contract: the player is a labelled, focusable region; ← → move
// between steps, Home/End jump, Space plays and pauses (only when autoplay is
// offered, never under prefers-reduced-motion); the caption is a polite live
// region with "Step n of N"; frames are decorative (`alt=""`) because the
// caption carries the meaning, and "Show all steps as a list" renders every
// step as an image with its caption as description, readable without the
// slideshow and printable.

import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType, type VNode } from 'vue'
import type { Form, Manifest, Theme } from '../manifest/schema.js'
import { NAME } from '../name.js'
import {
  defaultFetchJson,
  formForWidth,
  loadFlow,
  percentBox,
  percentPoint,
  playerStrings,
  slidesOf,
  slideOfText,
  slideText,
  type FetchJson,
  type PlayerStrings,
  type Slide
} from '../player/core.js'

type Status = 'idle' | 'loading' | 'ok' | 'missing' | 'invalid'

// Class prefix; style.css spells the same prefix (RENAME.md).
const CLASS = NAME

export const FlowPlayer = defineComponent({
  name: 'FlowPlayer',
  props: {
    /** Flow id (slug). */
    id: { type: String, required: true },
    /** URL base the published directory is served under. */
    base: { type: String, default: '/flows' },
    /** Reader's locale; also selects the built-in strings. */
    locale: { type: String, default: 'en' },
    fallbackLocale: { type: String, default: undefined },
    /** Colour scheme of the frames (default: the reader's `prefers-color-scheme`). */
    theme: { type: String as PropType<Theme>, default: undefined },
    /** Form factor of the frames (default: from the player's own width). */
    form: { type: String as PropType<Form>, default: undefined },
    /** Host shown in the fake address bar before the recorded path. */
    host: { type: String, default: '' },
    /** Overrides of the built-in strings. */
    strings: { type: Object as PropType<Partial<PlayerStrings>>, default: undefined },
    /** Turns a "Try next" slug into a link; no card when it returns null or is absent. */
    linkResolver: { type: Function as PropType<(slug: string) => string | null>, default: undefined },
    /** Keep the step in the URL query (`?slide-<id>=N`). */
    syncUrl: { type: Boolean, default: false },
    /** Fetch only when the player scrolls into view (default true). */
    lazy: { type: Boolean, default: true },
    /** Milliseconds per step when playing; 0 offers no autoplay. Never starts by itself. */
    autoplay: { type: Number, default: 0 },
    /** Title shown before the manifest loaded and in the placeholder. */
    title: { type: String, default: undefined },
    /** JSON fetcher (tests, custom auth); resolves null for anything missing. */
    fetchJson: { type: Function as PropType<FetchJson>, default: undefined }
  },
  setup(props, { slots, expose }) {
    const root = ref<HTMLElement | null>(null)
    const status = ref<Status>('idle')
    const manifest = ref<Manifest | null>(null)
    const frameUrl = ref<(file: string) => string>(() => '')
    const current = ref(0)
    const listMode = ref(false)
    const resolvedTheme = ref<Theme>('light')
    const playing = ref(false)
    const strings = computed(() => playerStrings(props.locale, props.strings))
    const slides = computed<Slide[]>(() => (manifest.value ? slidesOf(manifest.value) : []))
    const total = computed(() => slides.value.length)
    let observer: IntersectionObserver | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    let loadToken = 0

    const queryKey = (): string => `slide-${props.id}`
    const reducedMotion = (): boolean =>
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

    const go = (index: number): void => {
      if (!total.value) return
      current.value = Math.min(Math.max(index, 0), total.value - 1)
      if (props.syncUrl && typeof history !== 'undefined') {
        const url = new URL(location.href)
        url.searchParams.set(queryKey(), String(current.value + 1))
        history.replaceState(history.state, '', url)
      }
    }

    const stop = (): void => {
      playing.value = false
      if (timer) clearInterval(timer)
      timer = null
    }

    const play = (): void => {
      if (props.autoplay <= 0 || reducedMotion()) return
      playing.value = true
      timer = setInterval(() => {
        if (current.value >= total.value - 1) stop()
        else go(current.value + 1)
      }, props.autoplay)
    }

    const load = async (): Promise<void> => {
      const token = ++loadToken
      status.value = 'loading'
      const theme: Theme =
        props.theme ??
        (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      resolvedTheme.value = theme
      const form: Form = props.form ?? formForWidth(root.value?.clientWidth ?? 0)
      const result = await loadFlow(
        props.base,
        props.id,
        {
          locale: props.locale,
          theme,
          form,
          ...(props.fallbackLocale ? { fallbackLocale: props.fallbackLocale } : {})
        },
        props.fetchJson ?? defaultFetchJson
      )
      if (token !== loadToken) return
      if (result.status !== 'ok') {
        manifest.value = null
        status.value = result.status
        return
      }
      manifest.value = result.manifest
      frameUrl.value = result.frameUrl
      status.value = 'ok'
      const fromUrl = props.syncUrl ? Number(new URL(location.href).searchParams.get(queryKey())) : NaN
      current.value = 0
      if (Number.isInteger(fromUrl) && fromUrl > 0) go(fromUrl - 1)
    }

    onMounted(() => {
      if (props.lazy && typeof IntersectionObserver === 'function' && root.value) {
        observer = new IntersectionObserver(entries => {
          if (entries.some(e => e.isIntersecting)) {
            observer?.disconnect()
            observer = null
            void load()
          }
        })
        observer.observe(root.value)
      } else {
        void load()
      }
    })
    onBeforeUnmount(() => {
      observer?.disconnect()
      stop()
    })
    watch(
      () => [props.id, props.base, props.locale, props.theme, props.form, props.fallbackLocale],
      () => {
        if (status.value !== 'idle') void load()
      }
    )

    const onKeydown = (event: KeyboardEvent): void => {
      if (status.value !== 'ok' || listMode.value) return
      const actions: Record<string, () => void> = {
        ArrowLeft: () => {
          stop()
          go(current.value - 1)
        },
        ArrowRight: () => {
          stop()
          go(current.value + 1)
        },
        Home: () => {
          go(0)
        },
        End: () => {
          go(total.value - 1)
        },
        ' ': () => {
          if (playing.value) stop()
          else play()
        }
      }
      const action = actions[event.key]
      if (!action || (event.key === ' ' && props.autoplay <= 0)) return
      event.preventDefault()
      action()
    }

    expose({ go, load })

    const overlayStyle = (box: {
      left: number
      top: number
      width?: number
      height?: number
    }): Record<string, string> => ({
      left: `${box.left}%`,
      top: `${box.top}%`,
      ...(box.width === undefined ? {} : { width: `${box.width}%` }),
      ...(box.height === undefined ? {} : { height: `${box.height}%` })
    })

    const renderFrame = (slide: Exclude<Slide, { kind: 'chapter' }>, m: Manifest, list: boolean): VNode => {
      const overlays: VNode[] = []
      if (slide.kind === 'outcome') {
        for (const hl of slide.highlights ?? []) {
          overlays.push(
            h('div', { class: `${CLASS}-highlight`, style: overlayStyle(percentBox(hl, m.viewport)) }, [
              h('span', { class: `${CLASS}-label` }, hl.label)
            ])
          )
        }
      }
      if (slide.kind !== 'narration') {
        for (const an of slide.annotations ?? []) {
          overlays.push(
            h(
              'div',
              {
                class: [`${CLASS}-annotation`, `${CLASS}-annotation--${an.kind}`],
                style: overlayStyle(percentBox(an, m.viewport))
              },
              [h('span', { class: `${CLASS}-label` }, an.label)]
            )
          )
        }
      }
      if (slide.cursor && !m.touch) {
        overlays.push(
          h('div', {
            class: `${CLASS}-cursor`,
            style: overlayStyle(percentPoint(slide.cursor, m.viewport)),
            'aria-hidden': 'true'
          })
        )
      }
      if (slide.kind === 'narration' && !list) overlays.push(h('div', { class: `${CLASS}-narration` }, slide.text))
      return h('div', { class: `${CLASS}-frame` }, [
        h('div', { class: `${CLASS}-bar`, 'aria-hidden': 'true' }, [
          h(
            'span',
            { class: `${CLASS}-address` },
            `${props.host}${slide.path.startsWith('/') ? slide.path : ` ${slide.path}`}`
          ),
          slide.actor ? h('span', { class: `${CLASS}-actor` }, slide.actor) : null
        ]),
        h('div', { class: `${CLASS}-canvas` }, [
          h('img', {
            class: `${CLASS}-image`,
            src: frameUrl.value(slide.file),
            // In the slideshow the caption carries the meaning; in the list the image describes itself.
            alt: list ? slideText(slide) : '',
            width: m.viewport.w,
            height: m.viewport.h,
            loading: 'lazy',
            decoding: 'async'
          }),
          ...(list ? [] : overlays)
        ])
      ])
    }

    const renderPlaceholder = (): VNode =>
      h('div', { class: `${CLASS}-placeholder` }, [
        h('p', { class: `${CLASS}-placeholder-title` }, props.title ?? props.id),
        slots.default
          ? slots.default({ status: status.value })
          : h(
              'p',
              { class: `${CLASS}-placeholder-text` },
              status.value === 'loading' || status.value === 'idle' ? strings.value.loading : strings.value.unavailable
            )
      ])

    const renderList = (m: Manifest): VNode =>
      h(
        'ol',
        { class: `${CLASS}-list` },
        slides.value.map((slide, i) =>
          h('li', { key: i, class: `${CLASS}-list-item` }, [
            slide.kind === 'chapter'
              ? h(slide.level === 2 ? 'h3' : 'h4', { class: `${CLASS}-chapter-title` }, slide.text)
              : h('figure', { class: `${CLASS}-figure` }, [
                  renderFrame(slide, m, true),
                  h('figcaption', { class: `${CLASS}-caption` }, slideText(slide))
                ])
          ])
        )
      )

    const renderNextCard = (m: Manifest): VNode | null => {
      if (!m.next || current.value !== total.value - 1) return null
      const href = props.linkResolver?.(m.next.slug) ?? null
      if (!href) return null
      return h('a', { class: `${CLASS}-next`, href }, [
        h('span', { class: `${CLASS}-next-label` }, strings.value.tryNext),
        h('span', { class: `${CLASS}-next-why` }, m.next.why)
      ])
    }

    return (): VNode => {
      const m = manifest.value
      const s = strings.value
      const children: (VNode | null)[] = []
      if (status.value !== 'ok' || !m) {
        children.push(renderPlaceholder())
      } else if (listMode.value) {
        children.push(renderList(m))
      } else {
        const slide = slides.value[current.value]
        const label = slideOfText(s, current.value + 1, total.value)
        if (slide) {
          children.push(
            h('div', { class: `${CLASS}-stage`, role: 'group', 'aria-roledescription': s.slide, 'aria-label': label }, [
              slide.kind === 'chapter'
                ? h('div', { class: `${CLASS}-chapter` }, [
                    h(slide.level === 2 ? 'h3' : 'h4', { class: `${CLASS}-chapter-title` }, slide.text)
                  ])
                : renderFrame(slide, m, false)
            ])
          )
          children.push(
            h('p', { class: `${CLASS}-caption`, 'aria-live': 'polite' }, [
              h('span', { class: `${CLASS}-sr` }, `${label}: `),
              slide.kind === 'narration' ? '' : slideText(slide)
            ])
          )
        }
        children.push(renderNextCard(m))
      }
      if (status.value === 'ok' && m) {
        const controls: VNode[] = []
        if (!listMode.value) {
          controls.push(
            h(
              'button',
              {
                type: 'button',
                class: `${CLASS}-button`,
                'aria-label': s.previous,
                disabled: current.value === 0,
                onClick: () => {
                  stop()
                  go(current.value - 1)
                }
              },
              '‹'
            ),
            h('span', { class: `${CLASS}-counter`, 'aria-hidden': 'true' }, `${current.value + 1} / ${total.value}`),
            h(
              'button',
              {
                type: 'button',
                class: `${CLASS}-button`,
                'aria-label': s.next,
                disabled: current.value >= total.value - 1,
                onClick: () => {
                  stop()
                  go(current.value + 1)
                }
              },
              '›'
            )
          )
          if (props.autoplay > 0) {
            controls.push(
              h(
                'button',
                {
                  type: 'button',
                  class: `${CLASS}-button`,
                  'aria-pressed': playing.value,
                  onClick: () => {
                    if (playing.value) stop()
                    else play()
                  }
                },
                playing.value ? s.pause : s.play
              )
            )
          }
        }
        controls.push(
          h(
            'button',
            {
              type: 'button',
              class: [`${CLASS}-button`, `${CLASS}-mode`],
              'aria-pressed': listMode.value,
              onClick: () => {
                stop()
                listMode.value = !listMode.value
              }
            },
            listMode.value ? s.showSlides : s.showList
          )
        )
        children.push(h('div', { class: `${CLASS}-controls` }, controls))
      }
      return h(
        'section',
        {
          ref: root,
          class: [
            `${CLASS}-player`,
            `${CLASS}-player--${status.value}`,
            `${CLASS}-player--${props.theme ?? resolvedTheme.value}`
          ],
          'aria-roledescription': s.player,
          'aria-label': m?.title ?? props.title ?? props.id,
          tabindex: 0,
          onKeydown
        },
        children
      )
    }
  }
})
