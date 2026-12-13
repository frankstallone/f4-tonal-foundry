#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { buffer } from 'node:stream/consumers'
import { generatePalette, PaletteInputError } from '../dist/generate.js'

const help = `Usage: tonal-foundry [file.json | -]
       tonal-foundry --help | --version

Read one palette from a JSON file or standard input and print the result as JSON.
Use - to read from standard input explicitly. With no arguments in a terminal,
this command displays help.

Example:
  echo '{"scales":[{"name":"ocean","anchor":"#2563eb"}]}' | tonal-foundry`

async function run(args) {
  const [file] = args
  if (args.length > 1) throw new Error('Expected one input. See --help.')
  if (file === '--help' || (file === undefined && process.stdin.isTTY)) {
    return help
  }
  if (file === '--version') {
    const manifest = new URL('../package.json', import.meta.url)
    return JSON.parse(await readFile(manifest, 'utf8')).version
  }
  if (file?.startsWith('-') && file !== '-') {
    throw new Error(`Unknown option ${file}. See --help.`)
  }

  const bytes =
    file === undefined || file === '-'
      ? await buffer(process.stdin)
      : await readFile(file)
  let input
  try {
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new Error('Provide a valid UTF-8 JSON document.')
  }
  return JSON.stringify(generatePalette(input))
}

try {
  console.log(await run(process.argv.slice(2)))
} catch (error) {
  const field = error instanceof PaletteInputError ? error.field : undefined
  console.error(JSON.stringify({ error: { field, message: error.message } }))
  process.exitCode = 1
}
