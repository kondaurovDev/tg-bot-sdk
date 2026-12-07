/**
 * @module scaffold
 * Writes a new bot project: the template's files, a generated
 * `package.json`, and the secrets file with what the user gave.
 */
import { randomBytes } from "node:crypto"
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises"
import { basename, dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

export const TEMPLATES = {
  polling: "Long polling: runs anywhere Node does, no public URL needed",
  worker: "Cloudflare Worker: a webhook on the edge, deployed with wrangler"
} as const

export type Template = keyof typeof TEMPLATES

export const isTemplate = (value: string): value is Template => Object.hasOwn(TEMPLATES, value)

export interface ScaffoldOptions {
  /** Where to write the project; must not exist or be empty. */
  dir: string
  /** The `name` in `package.json` (and the Worker's name). */
  name: string
  template: Template
  /** From @BotFather; an empty value leaves a placeholder in the secrets file. */
  token?: string
}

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

const templatesDir = fileURLToPath(new URL("../templates/", import.meta.url))

/** npm drops `.gitignore` from a published package, so the template keeps it as `_gitignore`. */
const targetName = (file: string): string => (file === "_gitignore" ? ".gitignore" : file)

const listFiles = async (dir: string): Promise<string[]> => {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

const packageJson = (name: string, template: Template): object => {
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
const secrets = (template: Template, token: string): { file: string; content: string } => {
  const botToken = token === "" ? "PASTE_YOUR_TOKEN_FROM_BOTFATHER" : token
  if (template === "polling") return { file: ".env", content: `BOT_TOKEN=${botToken}\n` }
  const secret = randomBytes(32).toString("hex")
  return {
    file: ".dev.vars",
    content: `BOT_TOKEN=${botToken}\nWEBHOOK_SECRET=${secret}\n`
  }
}

const isEmptyOrMissing = async (dir: string): Promise<boolean> => {
  try {
    if (!(await stat(dir)).isDirectory()) return false
    return (await readdir(dir)).length === 0
  } catch {
    return true
  }
}

export type ScaffoldResult = { ok: true; files: string[] } | { ok: false; reason: string }

export const scaffold = async (options: ScaffoldOptions): Promise<ScaffoldResult> => {
  const { dir, name, template } = options
  if (!(await isEmptyOrMissing(dir))) {
    return { ok: false, reason: `${dir} already exists and is not empty` }
  }

  const source = join(templatesDir, template)
  const written: string[] = []
  const write = async (file: string, content: string): Promise<void> => {
    const target = join(dir, file)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, content)
    written.push(file)
  }

  for (const path of await listFiles(source)) {
    const file = relative(source, path)
    const content = (await readFile(path, "utf8")).replaceAll("{{name}}", name)
    await write(join(dirname(file), targetName(basename(file))), content)
  }
  await write("package.json", `${JSON.stringify(packageJson(name, template), null, 2)}\n`)
  const env = secrets(template, options.token ?? "")
  await write(env.file, env.content)

  return { ok: true, files: written.sort() }
}
