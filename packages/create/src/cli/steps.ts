/**
 * @module cli-steps
 * What to type next, in the commands of the package manager that ran us.
 */
import type { Template } from "../scaffold/project"

export const packageManager = (userAgent: string | undefined): string => {
  const name = userAgent?.split("/")[0]
  return name === "pnpm" || name === "yarn" || name === "bun" ? name : "npm"
}

/** `npm test` and `bun run test`: `bun test` is Bun's own test runner, not the script. */
const runScript = (pm: string, script: string): string => {
  if (pm === "bun") return `bun run ${script}`
  if (pm === "npm" && script !== "test") return `npm run ${script}`
  return `${pm} ${script}`
}

export const nextSteps = (
  dir: string,
  template: Template,
  pm: string,
  hasToken: boolean
): string[] => {
  const secrets = template === "polling" ? ".env" : ".dev.vars"
  return [
    `cd ${dir}`,
    `${pm} install`,
    runScript(pm, "test"),
    ...(hasToken ? [] : [`# put your token from @BotFather in ${secrets}`]),
    runScript(pm, "dev"),
    ...(template === "worker" ? ["# then deploy: see README.md"] : [])
  ]
}
