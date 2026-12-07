import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { runCli, type CliIo } from "~/cli/cli"

let cwd: string
let output: string[]

beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), "create-tsgram-"))
  output = []
})
afterEach(async () => {
  await rm(cwd, { recursive: true, force: true })
})

const io = (answers?: string[]): CliIo => ({
  ...(answers ? { ask: async () => answers.shift() ?? "" } : {}),
  log: (line) => output.push(line),
  cwd
})

const read = (path: string) => readFile(join(cwd, path), "utf8")

describe("npm create @tsgram", () => {
  it("writes the polling project with the flags alone", async () => {
    const code = await runCli(["My Bot", "--template", "polling", "--token", "123:abc"], io())

    expect(code).toBe(0)
    const pkg = JSON.parse(await read("My Bot/package.json"))
    expect(pkg).toMatchObject({
      name: "my-bot",
      private: true,
      type: "module",
      scripts: { dev: "tsx watch --env-file=.env src/main.ts", test: "vitest run" },
      dependencies: { tsgram: "^2.0.0" },
      devDependencies: { "@tsgram/emulator": "^2.0.0" }
    })
    expect(await read("My Bot/.env")).toBe("BOT_TOKEN=123:abc\n")
    expect(await read("My Bot/.gitignore")).toContain(".env")
    expect(await read("My Bot/README.md")).toMatch(/^# my-bot\n/)
    expect(await read("My Bot/src/bot.ts")).toContain("createBot()")
    expect(await read("My Bot/test/bot.test.ts")).toContain("makeTgBotEmulator")
    expect(output.join("\n")).toContain("npm run dev")
  })

  it("writes the Worker project with a generated webhook secret", async () => {
    const code = await runCli(["edge-bot", "-t", "worker", "-y"], {
      ...io(),
      userAgent: "pnpm/12.21.0 npm/? node/v24.0.0"
    })

    expect(code).toBe(0)
    const vars = await read("edge-bot/.dev.vars")
    expect(vars).toMatch(
      /^BOT_TOKEN=PASTE_YOUR_TOKEN_FROM_BOTFATHER\nWEBHOOK_SECRET=[0-9a-f]{64}\n$/
    )
    expect(await read("edge-bot/wrangler.jsonc")).toContain('"name": "edge-bot"')
    expect(JSON.parse(await read("edge-bot/package.json")).scripts.deploy).toBe("wrangler deploy")
    expect(output.join("\n")).toContain("pnpm install")
    expect(output.join("\n")).toContain("pnpm dev")
  })

  it("asks for what the flags did not give", async () => {
    const code = await runCli([], io(["asked-bot", "2", ""]))

    expect(code).toBe(0)
    expect(await read("asked-bot/wrangler.jsonc")).toContain('"name": "asked-bot"')
  })

  it("defaults to my-bot and polling without a terminal", async () => {
    expect(await runCli([], io())).toBe(0)
    expect(await read("my-bot/src/main.ts")).toContain("bot.run")
  })

  it("refuses a folder that is not empty and an unknown template", async () => {
    await writeFile(join(cwd, "taken"), "")
    expect(await runCli(["taken", "-y"], io())).toBe(1)
    expect(output.join("\n")).toContain("not empty")

    expect(await runCli(["fresh", "-t", "lambda"], io())).toBe(1)
    expect(output.join("\n")).toContain('Unknown template "lambda"')
  })
})
