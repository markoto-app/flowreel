// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// The URL scheme a player fetches, mirroring the directory layout the
// publisher writes: `<base>/<slug>/index.json` and
// `<base>/<slug>/<locale>/<variant>/manifest.json` with frames beside it.

const trim = (base: string): string => base.replace(/\/+$/, '')

export function flowIndexUrl(base: string, slug: string): string {
  return `${trim(base)}/${encodeURIComponent(slug)}/index.json`
}

export function manifestUrl(base: string, slug: string, locale: string, variant: string): string {
  return `${variantBaseUrl(base, slug, locale, variant)}/manifest.json`
}

export function variantBaseUrl(base: string, slug: string, locale: string, variant: string): string {
  return [trim(base), slug, locale, variant].map((part, i) => (i === 0 ? part : encodeURIComponent(part))).join('/')
}

export function frameUrl(base: string, slug: string, locale: string, variant: string, file: string): string {
  return `${variantBaseUrl(base, slug, locale, variant)}/${encodeURIComponent(file)}`
}
