// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// The slice of VitePress's API this integration uses, so the package builds
// without VitePress installed. Consumers compile against VitePress's own types.
declare module 'vitepress' {
  import type { Ref } from 'vue'
  export function useData(): { lang: Ref<string>; isDark: Ref<boolean> }
}
