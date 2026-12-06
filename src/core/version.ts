// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

import { readFileSync } from 'node:fs'
import { NAME } from '../name.js'

// `src/core` and `dist/core` both sit two levels below the package root.
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }

export const VERSION: string = pkg.version

/** `<name>@<version>`, stamped into every manifest. */
export const GENERATOR = `${NAME}@${VERSION}`
