#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: LatentSpace Labs GmbH

// The command line: publish, check, skipped. Exit codes: 0 ok, 1 the command
// found a problem (see each command), 2 usage or configuration error.

import fs from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { loadConfig, type ResolvedConfig } from '../core/config.js'
import { VERSION } from '../core/version.js'
import { NAME } from '../name.js'
import { check } from '../publish/check.js'
import { publish, publishAnnotations, publishSummaryJson, publishSummaryMarkdown } from '../publish/publish.js'
import { readSkippedFlows, skippedFlowsMarkdown, skippedFlowsWarnings } from '../publish/skips.js'

const USAGE = `Usage: ${NAME} <command> [options]

Commands:
  publish   copy the passed variants of the last run into the published directory
            --out DIR         published directory (default: config publish.dir)
            --git-friendly    keep frames that did not change visibly (for frames in git)
            --all             also flows no docs page embeds
            --summary FILE    write the Markdown summary to FILE
            --json FILE       write the result as JSON to FILE
            exit 1 when no variant passed, an embedded flow has no output, or output is invalid
  check     embeds resolve, "Try next" links resolve, caption translations exist
            --json            print the result as JSON
            --strict          missing translations are errors (default: under CI)
            exit 1 on any error
  skipped   list flows skipped for a provider outage
            --dir DIR         raw output directory (default: config outputDir)

Options for every command:
  --config FILE   config file (default: nearest ${NAME}.config.{ts,mts,js,mjs}); give it
                  once per suite to publish or check several suites together (suites
                  sharing a docs site or a published directory)
  --help, --version
`

const onGitHub = process.env.GITHUB_ACTIONS === 'true'

async function appendStepSummary(markdown: string): Promise<void> {
  const file = process.env.GITHUB_STEP_SUMMARY
  if (file && markdown) await fs.appendFile(file, `${markdown}\n`)
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      config: { type: 'string', multiple: true },
      out: { type: 'string' },
      dir: { type: 'string' },
      summary: { type: 'string' },
      json: { type: 'string' },
      'git-friendly': { type: 'boolean' },
      all: { type: 'boolean' },
      strict: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' }
    }
  })
  if (values.version) {
    console.log(VERSION)
    return 0
  }
  const command = positionals[0]
  if (values.help || !command) {
    console.log(USAGE)
    return values.help ? 0 : 2
  }
  if (positionals.length > 1) throw new UsageError(`unexpected argument: ${positionals[1] ?? ''}`)

  const configs: ResolvedConfig[] = []
  try {
    for (const file of values.config?.length ? values.config : [undefined]) {
      configs.push(await loadConfig(file ? { file } : {}))
    }
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error))
  }
  const [config] = configs
  if (!config) throw new UsageError('no config')
  if (values.out && configs.length > 1) throw new UsageError('--out takes one config')

  switch (command) {
    case 'publish': {
      const result = await publish(configs, {
        ...(values.out ? { outDir: values.out } : {}),
        ...(values['git-friendly'] ? { gitFriendly: true } : {}),
        ...(values.all ? { all: true } : {}),
        log: line => {
          console.log(`[${NAME}] ${line}`)
        }
      })
      const markdown = publishSummaryMarkdown(result)
      console.log(markdown)
      if (onGitHub) for (const line of publishAnnotations(result)) console.log(line)
      await appendStepSummary(markdown)
      if (values.summary) await fs.writeFile(values.summary, `${markdown}\n`)
      if (typeof values.json === 'string') await fs.writeFile(values.json, publishSummaryJson(result))
      if (result.exitCode) console.error(`[${NAME}] publish found problems (see above)`)
      return result.exitCode
    }
    case 'check': {
      const result = await check(configs, values.strict ? { strict: true } : {})
      if (values.json !== undefined) {
        console.log(JSON.stringify(result, null, 2))
      } else {
        for (const p of result.problems) console.log(`${p.level}: ${p.message}`)
        if (!result.problems.length) console.log(`[${NAME}] check: no problems`)
      }
      if (onGitHub) {
        for (const p of result.problems)
          console.log(`::${p.level} title=${NAME} check::${p.message.replace(/\n/g, ' ')}`)
      }
      return result.exitCode
    }
    case 'skipped': {
      const roots = values.dir ? [path.resolve(values.dir)] : [...new Set(configs.map(c => c.outputDir))]
      const skipped = (await Promise.all(roots.map(readSkippedFlows))).flat()
      if (onGitHub) for (const line of skippedFlowsWarnings(skipped)) console.log(line)
      const markdown = skippedFlowsMarkdown(skipped)
      if (markdown) {
        console.log(markdown)
        await appendStepSummary(markdown)
      }
      return 0
    }
    default:
      throw new UsageError(`unknown command "${command}"`)
  }
}

class UsageError extends Error {}

main(process.argv.slice(2)).then(
  code => {
    process.exitCode = code
  },
  (error: unknown) => {
    if (
      error instanceof UsageError ||
      (error instanceof TypeError && 'code' in error && String(error.code).startsWith('ERR_PARSE_ARGS'))
    ) {
      console.error(`${NAME}: ${error.message}\n\n${USAGE}`)
      process.exitCode = 2
      return
    }
    console.error(error)
    process.exitCode = 1
  }
)
