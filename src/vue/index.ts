// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// `flowreel/vue`: the player component. Import the default look once:
//   import 'flowreel/vue/style.css'

import type { App } from 'vue'
import { FlowPlayer } from './FlowPlayer.js'

export { FlowPlayer }
export {
  PLAYER_STRINGS,
  formForWidth,
  loadFlow,
  playerStrings,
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
