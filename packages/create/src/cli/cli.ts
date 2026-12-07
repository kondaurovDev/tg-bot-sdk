/**
 * @module cli
 * `npm create @tsgram [dir] [--template polling|worker] [--token <token>] [--yes]`:
 * asks for what the flags did not give (when there is a terminal to ask in),
 * writes the project and prints the next steps.
 */
import { basename, resolve } from "node:path"
import { parseArgs } from "node:util"

import { isTemplate, TEMPLATES } from "../scaffold/project"
import { scaffold } from "../scaffold/scaffold"
import { collectAnswers } from "./answers"
import { nextSteps, packageManager } from "./steps"

export interface CliIo {
  /** Asks a question; `undefined` when there is no terminal, so defaults apply. */
  ask?: (question: string) => Promise<string>
  log: (line: string) => void
  /** `npm_config_user_agent`, to print the commands of the package manager in use. */
  userAgent?: string
  cwd: string
}

const HELP = `Usage: npm create @tsgram [dir] -- [options]

Creates a Telegram bot in TypeScript with tsgram, with a test on the emulator.

Options:
  -t, --template <name>  ${Object.entries(TEMPLATES)
    .map(([name, description]) => `${name} (${description})`)
    .join("\n                         ")}
      --token <token>    the bot token from @BotFather, written to the secrets file
  -y, --yes              ask nothing: the defaults for whatever is not given
  -h, --help             this text`

/** A valid npm package name from a folder name. */
const toPackageName = (dir: string): string =>
  basename(dir)
    .toLowerCase()
    .replace(/[^a-z0-9-._~]/g, "-")
    .replace(/^[-._]+/, "") || "my-bot"

const parse = (argv: readonly string[]) =>
  parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      template: { type: "string", short: "t" },
      token: { type: "string" },
      yes: { type: "boolean", short: "y" },
      help: { type: "boolean", short: "h" }
    }
  })

export const runCli = async (argv: readonly string[], io: CliIo): Promise<number> => {
  let parsed: ReturnType<typeof parse>
  try {
    parsed = parse(argv)
  } catch (error) {
    io.log(error instanceof Error ? error.message : String(error))
    io.log(HELP)
    return 1
  }
  const { values, positionals } = parsed
  if (values.help) {
    io.log(HELP)
    return 0
  }

  const ask = values.yes ? undefined : io.ask
  const flags = { dir: positionals[0], template: values.template, token: values.token }
  const { dir, template, token } = await collectAnswers(flags, ask, io)
  if (!isTemplate(template)) {
    io.log(`Unknown template "${template}": ${Object.keys(TEMPLATES).join(", ")}`)
    return 1
  }

  const result = await scaffold({
    dir: resolve(io.cwd, dir),
    name: toPackageName(dir),
    template,
    token
  })
  if (!result.ok) {
    io.log(result.reason)
    return 1
  }
  const steps = nextSteps(dir, template, packageManager(io.userAgent), token !== "")
  for (const line of [
    "",
    `Created ${dir} (${template}). Next:`,
    "",
    ...steps.map((s) => `  ${s}`)
  ]) {
    io.log(line)
  }
  io.log("")
  io.log("Docs: https://tg-bot-sdk.website")
  return 0
}
