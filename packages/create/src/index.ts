#!/usr/bin/env node
import { createInterface } from "node:readline/promises"

import { runCli } from "./cli/cli"

const terminal =
  process.stdin.isTTY && process.stdout.isTTY
    ? createInterface({ input: process.stdin, output: process.stdout })
    : undefined

runCli(process.argv.slice(2), {
  ...(terminal ? { ask: (question: string) => terminal.question(question) } : {}),
  log: (line) => console.log(line),
  ...(process.env.npm_config_user_agent ? { userAgent: process.env.npm_config_user_agent } : {}),
  cwd: process.cwd()
})
  .then((code) => {
    process.exitCode = code
  })
  .catch((error: unknown) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => terminal?.close())
