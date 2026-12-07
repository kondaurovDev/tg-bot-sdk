/**
 * @module scaffold-project
 * What a generated project is: its templates, the `package.json` written
 * for each, and the secrets file with what the user gave.
 */
import { randomBytes } from "node:crypto"

export const TEMPLATES = {
  polling: "Long polling: runs anywhere Node does, no public URL needed",
  worker: "Cloudflare Worker: a webhook on the edge, deployed with wrangler"
} as const

export type Template = keyof typeof TEMPLATES

export const isTemplate = (value: string): value is Template => Object.hasOwn(TEMPLATES, value)

/** The versions the generated `package.json` asks for. */
export const VERSIONS = {
  tsgram: "^2.0.0",
  emulator: "^2.0.0",
  typesNode: "^24.0.0",
  tsx: "^4.23.0",
  typescript: "^7.0.0",
  vitest: "^5.1.0",
  wrangler: "^4.166.0"
}

export const packageJson = (name: string, template: Template): object => {
  const common = {
    test: "vitest run",
    typecheck: "tsc"
  }
  const devCommon = {
    "@tsgram/emulator": VERSIONS.emulator,
    typescript: VERSIONS.typescript,
    vitest: VERSIONS.vitest
  }
  if (template === "polling") {
    return {
      name,
      private: true,
      type: "module",
      scripts: {
        dev: "tsx watch --env-file=.env src/main.ts",
        start: "tsx --env-file=.env src/main.ts",
        ...common
      },
      dependencies: { tsgram: VERSIONS.tsgram },
      devDependencies: {
        ...devCommon,
        "@types/node": VERSIONS.typesNode,
        tsx: VERSIONS.tsx
      }
    }
  }
  return {
    name,
    private: true,
    type: "module",
    scripts: {
      dev: "wrangler dev",
      deploy: "wrangler deploy",
      ...common
    },
    dependencies: { tsgram: VERSIONS.tsgram },
    devDependencies: { ...devCommon, wrangler: VERSIONS.wrangler }
  }
}

/** `.env` for polling, `.dev.vars` (wrangler's local secrets) for the Worker. */
export const secrets = (template: Template, token: string): { file: string; content: string } => {
  const botToken = token === "" ? "PASTE_YOUR_TOKEN_FROM_BOTFATHER" : token
  if (template === "polling") return { file: ".env", content: `BOT_TOKEN=${botToken}\n` }
  const secret = randomBytes(32).toString("hex")
  return {
    file: ".dev.vars",
    content: `BOT_TOKEN=${botToken}\nWEBHOOK_SECRET=${secret}\n`
  }
}
