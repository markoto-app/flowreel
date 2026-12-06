// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// `flowreel/vue`: the player component. Import the default look once:
//   import 'flowreel/vue/style.css'

import type { App } from 'vue'
import { FlowPlayer } from './FlowPlayer.js'

export { FlowPlayer }
export type { LinkResolver } from './FlowPlayer.js'
export {
  DEFAULT_FORM_BREAKPOINT,
  PLAYER_STRINGS,
  captionedText,
  fitFrame,
  formForViewport,
  formForWidth,
  loadFlow,
  playerStrings,
  resolveLocale,
  resolveVariant,
  type FetchJson,
  type LoadResult,
  type PlayerStrings,
  type VariantWish
} from '../player/core.js'

/** Vue plugin: registers `<FlowPlayer>` globally. */
export const FlowPlayerPlugin = {
  install(app: App): void {
    app.component('FlowPlayer', FlowPlayer)
  }
}
