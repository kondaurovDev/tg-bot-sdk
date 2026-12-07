/**
 * @module cli
 * `npm create @tsgram [dir] [--template polling|worker] [--token <token>] [--yes]`:
 * asks for what the flags did not give (when there is a terminal to ask in),
 * writes the project and prints the next steps.
 */
import { basename, resolve } from "node:path"
import { parseArgs } from "node:util"

import { isTemplate, scaffold, TEMPLATES, type Template } from "./scaffold"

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

const packageManager = (userAgent: string | undefined): string => {
  const name = userAgent?.split("/")[0]
  return name === "pnpm" || name === "yarn" || name === "bun" ? name : "npm"
}

/** A valid npm package name from a folder name. */
const toPackageName = (dir: string): string =>
  basename(dir)
    .toLowerCase()
    .replace(/[^a-z0-9-._~]/g, "-")
    .replace(/^[-._]+/, "") || "my-bot"

const nextSteps = (dir: string, template: Template, pm: string, hasToken: boolean): string[] => {
  // `npm test` and `bun run test`: `bun test` is Bun's own test runner, not the script
  const run = (script: string) =>
    pm === "bun"
      ? `bun run ${script}`
      : pm === "npm" && script !== "test"
        ? `npm run ${script}`
        : `${pm} ${script}`
  const steps = [`cd ${dir}`, `${pm} install`, run("test")]
  if (template === "polling") {
    if (!hasToken) steps.push("# put your token from @BotFather in .env")
    steps.push(run("dev"))
  } else {
    if (!hasToken) steps.push("# put your token from @BotFather in .dev.vars")
    steps.push(run("dev"), "# then deploy: see README.md")
  }
  return steps
}

export const runCli = async (argv: readonly string[], io: CliIo): Promise<number> => {
  let parsed
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        template: { type: "string", short: "t" },
        token: { type: "string" },
        yes: { type: "boolean", short: "y" },
        help: { type: "boolean", short: "h" }
      }
    })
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

  let dir = positionals[0] ?? ""
  if (dir === "" && ask) dir = (await ask("Project folder (my-bot): ")).trim()
  if (dir === "") dir = "my-bot"

  let template = values.template ?? ""
  if (template === "" && ask) {
    const names = Object.keys(TEMPLATES)
    io.log("Template:")
    names.forEach((name, index) => {
      io.log(`  ${index + 1}. ${name} — ${Object.values(TEMPLATES)[index]}`)
    })
    const answer = (await ask("Pick one (1): ")).trim()
    template = names[Number(answer) - 1] ?? (answer === "" ? "polling" : answer)
  }
  if (template === "") template = "polling"
  if (!isTemplate(template)) {
    io.log(`Unknown template "${template}": ${Object.keys(TEMPLATES).join(", ")}`)
    return 1
  }

  let token = values.token ?? ""
  if (token === "" && ask) {
    token = (await ask("Bot token from @BotFather (Enter to add it later): ")).trim()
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

  const pm = packageManager(io.userAgent)
  io.log("")
  io.log(`Created ${dir} (${template}). Next:`)
  io.log("")
  for (const step of nextSteps(dir, template, pm, token !== "")) io.log(`  ${step}`)
  io.log("")
  io.log("Docs: https://tg-bot-sdk.website")
  return 0
}
