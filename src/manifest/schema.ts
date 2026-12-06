// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// The one definition of what a recorded flow looks like on disk. The recorder
// writes it, the publisher validates it, `schema/*.schema.json` is generated
// from it (scripts/generate-schema.mjs) and the browser player checks the
// same shape with a small hand-written guard (./guard.ts) instead of shipping
// zod to readers. The manifest version is independent of the package version.

import * as z from 'zod'

export const MANIFEST_VERSION = 3
export const INDEX_VERSION = 1

/**
 * Last pointer position in viewport pixels, or null: no cursor is drawn. Null
 * until the actor's first pointer action (a click, hover or tap through the
 * flow's verbs, or a real press), and for frames that hide it.
 */
const Cursor = z.object({ x: z.number(), y: z.number() }).nullable()

const Box = {
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number()
}

export const AnnotationKindSchema = z.enum(['arrow', 'box', 'pin'])

export const AnnotationSchema = z.object({
  label: z.string(),
  kind: AnnotationKindSchema,
  ...Box
})

export const HighlightSchema = z.object({ label: z.string(), ...Box })

const Framed = {
  file: z.string().regex(/^\d{2,}\.(webp|png|avif)$/),
  cursor: Cursor,
  /** Address-bar text: the page path (plus allow-listed query parameters, ids normalised) or an override. */
  path: z.string(),
  /** Host the address bar shows before `path` (after the config's `displayHosts`); absent for overrides and non-http pages. */
  host: z.string().optional(),
  /** Label of a spawned actor; frames of the primary actor carry none. */
  actor: z.string().optional()
}

export const ChapterEntrySchema = z.object({
  kind: z.literal('chapter'),
  text: z.string(),
  /** Catalog key the text was resolved from, when it was written as a key. */
  textKey: z.string().optional(),
  level: z.union([z.literal(2), z.literal(3)])
})

export const NarrationEntrySchema = z.object({
  kind: z.literal('narration'),
  text: z.string(),
  textKey: z.string().optional(),
  ...Framed
})

export const ApproachEntrySchema = z.object({
  kind: z.literal('approach'),
  caption: z.string(),
  captionKey: z.string().optional(),
  annotations: z.array(AnnotationSchema).optional(),
  ...Framed
})

export const OutcomeEntrySchema = z.object({
  kind: z.literal('outcome'),
  caption: z.string(),
  captionKey: z.string().optional(),
  highlights: z.array(HighlightSchema).optional(),
  annotations: z.array(AnnotationSchema).optional(),
  /** The flow's hero frame: the first outcome marked as hero. */
  hero: z.literal(true).optional(),
  ...Framed
})

export const FlowEntrySchema = z.discriminatedUnion('kind', [
  ChapterEntrySchema,
  NarrationEntrySchema,
  ApproachEntrySchema,
  OutcomeEntrySchema
])

export const NextLinkSchema = z.object({
  slug: z.string().min(1),
  why: z.string(),
  whyKey: z.string().optional()
})

export const ThemeSchema = z.enum(['light', 'dark'])
export const FormSchema = z.enum(['desktop', 'mobile'])

/** A flow id: lower-case letters, digits and single dashes. */
export const FlowIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
/** A locale or variant directory name. */
export const SegmentSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/)

export const ManifestSchema = z.object({
  version: z.literal(MANIFEST_VERSION),
  /** `<package>@<version>` that recorded the manifest. */
  generator: z.string(),
  /** The flow's title in this locale: the test title, or its catalog translation (`captions.titleKey`). */
  title: z.string(),
  /** Catalog key the title was translated from, when it was. */
  titleKey: z.string().optional(),
  /** The flow id (directory name, embed id). */
  slug: FlowIdSchema,
  /** The config's `suite`, when it names one. */
  suite: FlowIdSchema.optional(),
  /** Locale of the UI and of the captions. */
  locale: SegmentSchema,
  /** Free-form variant name (directory name), e.g. `light-desktop`. */
  variant: SegmentSchema,
  theme: ThemeSchema.optional(),
  form: FormSchema.optional(),
  /** Captured with a touch-enabled context. */
  touch: z.boolean().optional(),
  /** Source viewport; overlays scale by displayed width / `viewport.w`. */
  viewport: z.object({ w: z.number().int().positive(), h: z.number().int().positive() }),
  /** Labels of spawned actors, in spawn order. */
  actors: z.array(z.string()).optional(),
  entries: z.array(FlowEntrySchema),
  next: NextLinkSchema.optional()
})

export const IndexVariantSchema = z.object({
  locale: SegmentSchema,
  variant: SegmentSchema,
  theme: ThemeSchema.optional(),
  form: FormSchema.optional()
})

/** `<slug>/index.json`, written by the publisher: what a player may fetch for a flow. */
export const FlowIndexSchema = z.object({
  version: z.literal(INDEX_VERSION),
  slug: FlowIdSchema,
  /** The suite that published the flow; only that suite's `publish` replaces or removes it. */
  suite: FlowIdSchema.optional(),
  title: z.string(),
  variants: z.array(IndexVariantSchema)
})

export type Annotation = z.infer<typeof AnnotationSchema>
export type AnnotationKind = z.infer<typeof AnnotationKindSchema>
export type Highlight = z.infer<typeof HighlightSchema>
export type ChapterEntry = z.infer<typeof ChapterEntrySchema>
export type NarrationEntry = z.infer<typeof NarrationEntrySchema>
export type ApproachEntry = z.infer<typeof ApproachEntrySchema>
export type OutcomeEntry = z.infer<typeof OutcomeEntrySchema>
export type FlowEntry = z.infer<typeof FlowEntrySchema>
export type NextLink = z.infer<typeof NextLinkSchema>
export type Theme = z.infer<typeof ThemeSchema>
export type Form = z.infer<typeof FormSchema>
export type Manifest = z.infer<typeof ManifestSchema>
export type FlowIndex = z.infer<typeof FlowIndexSchema>
export type IndexVariant = z.infer<typeof IndexVariantSchema>

/** Parse a manifest; throws a readable error naming the first problems. */
export function parseManifest(value: unknown): Manifest {
  const result = ManifestSchema.safeParse(value)
  if (!result.success) throw new Error(`invalid manifest: ${z.prettifyError(result.error)}`)
  return result.data
}

export function parseFlowIndex(value: unknown): FlowIndex {
  const result = FlowIndexSchema.safeParse(value)
  if (!result.success) throw new Error(`invalid flow index: ${z.prettifyError(result.error)}`)
  return result.data
}
