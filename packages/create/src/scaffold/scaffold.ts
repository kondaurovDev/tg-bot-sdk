/**
 * @module scaffold
 * Writes a new bot project: the template's files, a generated
 * `package.json`, and the secrets file with what the user gave.
 */
import { existsSync } from "node:fs"
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises"
import { basename, dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import { packageJson, secrets, type Template } from "./project"

export interface ScaffoldOptions {
  /** Where to write the project; must not exist or be empty. */
  dir: string
  /** The `name` in `package.json` (and the Worker's name). */
  name: string
  template: Template
  /** From @BotFather; an empty value leaves a placeholder in the secrets file. */
  token?: string
}

/** The package's `templates/`, found upwards: this module runs from `src/` in tests, `dist/` when published. */
const findTemplates = (): string => {
  let dir = dirname(fileURLToPath(import.meta.url))
  while (!existsSync(join(dir, "templates"))) {
    const parent = dirname(dir)
    if (parent === dir) throw new Error("create: the templates folder is missing")
    dir = parent
  }
  return join(dir, "templates")
}

const templatesDir = findTemplates()

/** npm drops `.gitignore` from a published package, so the template keeps it as `_gitignore`. */
const targetName = (file: string): string => (file === "_gitignore" ? ".gitignore" : file)

const listFiles = async (dir: string): Promise<string[]> => {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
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
