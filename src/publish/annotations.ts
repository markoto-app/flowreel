// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

/** Escape a GitHub Actions workflow-command message (`%`, CR, LF). */
export function escapeAnnotation(value: string): string {
  return value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')
}

export function annotation(level: 'error' | 'warning' | 'notice', title: string, message: string): string {
  return `::${level} title=${escapeAnnotation(title).replace(/[:,]/g, ' ')}::${escapeAnnotation(message)}`
}
