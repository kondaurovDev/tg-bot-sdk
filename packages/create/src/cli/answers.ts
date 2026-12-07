/**
 * @module cli-answers
 * The folder, the template and the token: from the flags, else asked for
 * when there is a terminal, else the defaults.
 */
import { TEMPLATES } from "../scaffold/project"
import type { CliIo } from "./cli"

export interface Answers {
  dir: string
  template: string
  token: string
}

type Ask = ((question: string) => Promise<string>) | undefined

const askDir = async (given: string | undefined, ask: Ask): Promise<string> => {
  const dir = given ?? (ask ? (await ask("Project folder (my-bot): ")).trim() : "")
  return dir === "" ? "my-bot" : dir
}

/** A number picks from the list; a name is taken as typed; Enter is the first. */
const askTemplate = async (given: string | undefined, ask: Ask, io: CliIo): Promise<string> => {
  if (given !== undefined) return given
  if (!ask) return "polling"
  const names = Object.keys(TEMPLATES)
  io.log("Template:")
  for (const [index, [name, description]] of Object.entries(TEMPLATES).entries()) {
    io.log(`  ${index + 1}. ${name} — ${description}`)
  }
  const answer = (await ask("Pick one (1): ")).trim()
  if (answer === "") return "polling"
  return names[Number(answer) - 1] ?? answer
}

const askToken = async (given: string | undefined, ask: Ask): Promise<string> => {
  if (given !== undefined) return given
  return ask ? (await ask("Bot token from @BotFather (Enter to add it later): ")).trim() : ""
}

export const collectAnswers = async (
  flags: { dir?: string | undefined; template?: string | undefined; token?: string | undefined },
  ask: Ask,
  io: CliIo
): Promise<Answers> => ({
  dir: await askDir(flags.dir, ask),
  template: await askTemplate(flags.template, ask, io),
  token: await askToken(flags.token, ask)
})
