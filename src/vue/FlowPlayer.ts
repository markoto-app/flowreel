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
// slideshow and printable. Every frame can be enlarged: a button over the
// frame (click, Enter or Space) opens it at full size in a modal dialog that
// is labelled by the step's caption, keeps focus inside, closes on Escape, a
// click on the backdrop or its close button, and returns focus to the frame.

import {
  computed,
  defineComponent,
  h,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type PropType,
  type VNode
} from 'vue'
import type { Form, Manifest, Theme } from '../manifest/schema.js'
import { NAME } from '../name.js'
import {
  DEFAULT_FORM_BREAKPOINT,
  DIALOG_MARGIN,
  captionedText,
  defaultFetchJson,
  fitFrame,
  formForViewport,
  formMediaQuery,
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

/** Turns a "Try next" slug into a link for the reader's locale (the player's `locale` prop). */
export type LinkResolver = (slug: string, locale: string) => string | null

type FrameMode = 'slide' | 'list' | 'zoom'

let instances = 0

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
    /**
     * Form factor of the frames. Default: from the reader's viewport (desktop
     * from `formBreakpoint` up), decided after mounting, never during a server render.
     */
    form: { type: String as PropType<Form>, default: undefined },
    /** Viewport width (CSS px) from which desktop frames are chosen when `form` is unset. */
    formBreakpoint: { type: Number, default: DEFAULT_FORM_BREAKPOINT },
    /** Host shown in the address bar for frames that recorded none (recorded before 0.1.0-next.1, or hidden). */
    host: { type: String, default: '' },
    /** Overrides of the built-in strings. */
    strings: { type: Object as PropType<Partial<PlayerStrings>>, default: undefined },
    /** Turns a "Try next" slug into a link; no card when it returns null or is absent. */
    linkResolver: { type: Function as PropType<LinkResolver>, default: undefined },
    /** Keep the step in the URL query (`?slide-<id>=N`). */
    syncUrl: { type: Boolean, default: false },
    /** Fetch only when the player scrolls into view (default true). */
    lazy: { type: Boolean, default: true },
    /** Milliseconds per step when playing; 0 offers no autoplay. Never starts by itself. */
    autoplay: { type: Number, default: 0 },
    /**
     * The player's accessible name and the placeholder's title. When unset: the
     * manifest's title (the flow title in the frames' locale) once loaded, else the flow id.
     */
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
    const viewportForm = ref<Form | null>(null)
    const zoomed = ref<number | null>(null)
    const dialog = ref<HTMLDialogElement | null>(null)
    const closeButton = ref<HTMLButtonElement | null>(null)
    const uid = `${CLASS}-${String(++instances)}`
    /** Width (CSS px) of the enlarged frame's image once measured; null: the CSS fallback. */
    const zoomWidth = ref<number | null>(null)
    let zoomTrigger: HTMLElement | null = null
    /** The page's own `overflow`, restored when the dialog closes. */
    let pageOverflow: string | null = null
    let media: MediaQueryList | null = null
    const onMediaChange = (): void => {
      viewportForm.value = formForViewport(props.formBreakpoint)
    }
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
      const form: Form = props.form ?? viewportForm.value ?? 'desktop'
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

    const watchViewport = (): void => {
      media?.removeEventListener('change', onMediaChange)
      media = typeof matchMedia === 'function' ? matchMedia(formMediaQuery(props.formBreakpoint)) : null
      media?.addEventListener('change', onMediaChange)
      onMediaChange()
    }

    onMounted(() => {
      watchViewport()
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
      if (pageOverflow !== null) {
        removeEventListener('resize', refit)
        lockPage(false)
      }
      observer?.disconnect()
      media?.removeEventListener('change', onMediaChange)
      stop()
    })
    watch(() => props.formBreakpoint, watchViewport)
    watch(
      () => [props.id, props.base, props.locale, props.theme, props.form ?? viewportForm.value, props.fallbackLocale],
      (next, previous) => {
        if (status.value === 'idle' || next.every((v, i) => v === previous[i])) return
        zoomed.value = null
        void load()
      }
    )

    // Fit the enlarged frame in both dimensions: measure what the dialog adds
    // around the image (header, address bar, padding, borders; its full
    // content size, so a dialog already capped by max-height counts whole),
    // then scale the image to what is left of the viewport.
    const fitZoom = (): void => {
      const el = dialog.value
      const m = manifest.value
      const canvas = el?.querySelector<HTMLElement>(`.${CLASS}-canvas`)
      if (!el || !m || !canvas || typeof innerWidth !== 'number') return
      const chrome = {
        x: el.scrollWidth + (el.offsetWidth - el.clientWidth) - canvas.offsetWidth,
        y: el.scrollHeight + (el.offsetHeight - el.clientHeight) - canvas.offsetHeight
      }
      zoomWidth.value = fitFrame(m.viewport, { width: innerWidth, height: innerHeight }, chrome).width
    }
    const refit = (): void => {
      fitZoom()
      // A narrower frame can wrap the header onto another line: measure once more.
      void nextTick(fitZoom)
    }

    const lockPage = (lock: boolean): void => {
      if (typeof document === 'undefined') return
      const style = document.documentElement.style
      if (lock && pageOverflow === null) {
        pageOverflow = style.overflow
        style.overflow = 'hidden'
      } else if (!lock && pageOverflow !== null) {
        style.overflow = pageOverflow
        pageOverflow = null
      }
    }

    const openZoom = (index: number, event: Event): void => {
      zoomTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
      stop()
      zoomWidth.value = null
      zoomed.value = index
      void nextTick(() => {
        const el = dialog.value
        if (el && !el.open) {
          if (typeof el.showModal === 'function') el.showModal()
          else el.setAttribute('open', '')
        }
        // No page scroll behind the dialog (a modal dialog alone does not stop it).
        lockPage(true)
        addEventListener('resize', refit)
        refit()
        closeButton.value?.focus()
      })
    }

    const closeZoom = (): void => {
      if (zoomed.value === null) return
      zoomed.value = null
      zoomWidth.value = null
      removeEventListener('resize', refit)
      lockPage(false)
      const el = dialog.value
      if (el?.open) {
        if (typeof el.close === 'function') el.close()
        else el.removeAttribute('open')
      }
      const trigger = zoomTrigger
      zoomTrigger = null
      void nextTick(() => {
        trigger?.focus()
      })
    }

    const onDialogKeydown = (event: KeyboardEvent): void => {
      // Keys inside the dialog never drive the slideshow behind it.
      event.stopPropagation()
      if (event.key === 'Escape') {
        event.preventDefault()
        closeZoom()
        return
      }
      if (event.key !== 'Tab' || !dialog.value) return
      // Focus stays inside: wrap from the last focusable to the first and back.
      const focusable = [
        ...dialog.value.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])')
      ].filter(el => !el.hasAttribute('disabled'))
      const first = focusable[0]
      const last = focusable.at(-1)
      if (!first || !last) return
      const active = document.activeElement
      if (event.shiftKey ? active === first || !dialog.value.contains(active) : active === last) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      }
    }

    const onKeydown = (event: KeyboardEvent): void => {
      if (status.value !== 'ok' || listMode.value || zoomed.value !== null) return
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

    expose({ go, load, closeZoom })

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

    const renderFrame = (
      slide: Exclude<Slide, { kind: 'chapter' }>,
      m: Manifest,
      mode: FrameMode,
      index: number
    ): VNode => {
      const list = mode === 'list'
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
      const host = slide.host ?? props.host
      const address = host ? `${host}${slide.path.startsWith('/') ? slide.path : ` ${slide.path}`}` : slide.path
      // Enlarged: the frame's own size, scaled down to fit the screen in both
      // dimensions (measured once open; until then the width alone decides).
      const zoomStyle =
        mode === 'zoom'
          ? {
              width:
                zoomWidth.value === null
                  ? `min(${String(m.viewport.w)}px, calc(100vw - ${String(DIALOG_MARGIN + 32)}px))`
                  : `${String(zoomWidth.value)}px`
            }
          : undefined
      return h('div', { class: `${CLASS}-frame` }, [
        h('div', { class: `${CLASS}-bar`, 'aria-hidden': 'true' }, [
          h('span', { class: `${CLASS}-address` }, address),
          slide.actor ? h('span', { class: `${CLASS}-actor` }, slide.actor) : null
        ]),
        h('div', { class: `${CLASS}-canvas`, ...(zoomStyle ? { style: zoomStyle } : {}) }, [
          h('img', {
            class: `${CLASS}-image`,
            src: frameUrl.value(slide.file),
            // In the slideshow the caption carries the meaning; in the list and enlarged the image describes itself.
            alt: mode === 'slide' ? '' : slideText(slide),
            width: m.viewport.w,
            height: m.viewport.h,
            loading: mode === 'zoom' ? 'eager' : 'lazy',
            decoding: 'async'
          }),
          ...(list ? [] : overlays),
          mode === 'zoom'
            ? null
            : h('button', {
                type: 'button',
                class: `${CLASS}-zoom`,
                'aria-label': `${strings.value.enlarge}: ${slideText(slide)}`,
                'aria-haspopup': 'dialog',
                onClick: (event: Event) => {
                  openZoom(index, event)
                }
              })
        ])
      ])
    }

    const renderDialog = (m: Manifest): VNode | null => {
      const index = zoomed.value
      const slide = index === null ? undefined : slides.value[index]
      if (index === null || !slide || slide.kind === 'chapter') return null
      const titleId = `${uid}-zoom-title`
      return h(
        'dialog',
        {
          ref: dialog,
          class: `${CLASS}-dialog`,
          'aria-labelledby': titleId,
          'aria-modal': 'true',
          onKeydown: onDialogKeydown,
          onCancel: (event: Event) => {
            event.preventDefault()
            closeZoom()
          },
          onClose: closeZoom,
          onClick: (event: MouseEvent) => {
            // A click on the backdrop lands on the dialog element itself.
            if (event.target === event.currentTarget) closeZoom()
          }
        },
        [
          h('div', { class: `${CLASS}-dialog-head` }, [
            h(
              'p',
              { id: titleId, class: `${CLASS}-dialog-title` },
              captionedText(strings.value, slideOfText(strings.value, index + 1, total.value), slideText(slide))
            ),
            h(
              'button',
              { ref: closeButton, type: 'button', class: `${CLASS}-button`, onClick: closeZoom },
              strings.value.close
            )
          ]),
          renderFrame(slide, m, 'zoom', index)
        ]
      )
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
                  renderFrame(slide, m, 'list', i),
                  h('figcaption', { class: `${CLASS}-caption` }, slideText(slide))
                ])
          ])
        )
      )

    const renderNextCard = (m: Manifest): VNode | null => {
      if (!m.next || current.value !== total.value - 1) return null
      const href = props.linkResolver?.(m.next.slug, props.locale) ?? null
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
        const [before = '', after = ''] = captionedText(s, label, '\u0000').split('\u0000')
        if (slide) {
          children.push(
            h('div', { class: `${CLASS}-stage`, role: 'group', 'aria-roledescription': s.slide, 'aria-label': label }, [
              slide.kind === 'chapter'
                ? h('div', { class: `${CLASS}-chapter` }, [
                    h(slide.level === 2 ? 'h3' : 'h4', { class: `${CLASS}-chapter-title` }, slide.text)
                  ])
                : renderFrame(slide, m, 'slide', current.value)
            ])
          )
          children.push(
            h('p', { class: `${CLASS}-caption`, 'aria-live': 'polite' }, [
              // The label and its separator are for screen readers; the caption is visible.
              h('span', { class: `${CLASS}-sr` }, before),
              slide.kind === 'narration' ? '' : slideText(slide),
              after ? h('span', { class: `${CLASS}-sr` }, after) : null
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
                zoomed.value = null
                listMode.value = !listMode.value
              }
            },
            listMode.value ? s.showSlides : s.showList
          )
        )
        children.push(h('div', { class: `${CLASS}-controls` }, controls))
        children.push(renderDialog(m))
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
          'aria-label': props.title ?? m?.title ?? props.id,
          tabindex: 0,
          onKeydown
        },
        children
      )
    }
  }
})
