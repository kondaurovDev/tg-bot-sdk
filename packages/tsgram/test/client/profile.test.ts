import { describe, expect, it } from "vitest"

import type { Api } from "~/api/index"
import { applyBotProfile } from "~/client/profile"
import type { ExecuteMethod } from "~/client/execute"

/** A bot's profile in memory behind `execute`, with the calls it received. */
const fakeBot = (photos = 0) => {
  const state = {
    name: "Bot",
    description: "",
    short_description: "",
    commands: [] as { command: string; description: string }[]
  }
  const calls: string[] = []
  const answers: { [M in keyof Api]?: (input: Record<string, unknown>) => unknown } = {
    get_me: () => ({ id: 7, is_bot: true, first_name: state.name }),
    get_my_name: () => ({ name: state.name }),
    get_my_description: () => ({ description: state.description }),
    get_my_short_description: () => ({ short_description: state.short_description }),
    get_my_commands: () => state.commands,
    get_user_profile_photos: () => ({ total_count: photos, photos: [] })
  }
  const execute = (async (method: keyof Api, input: Record<string, unknown>) => {
    calls.push(method)
    if (method.startsWith("set_")) {
      Object.assign(state, input)
      return true
    }
    return answers[method]?.(input)
  }) as ExecuteMethod
  return { client: { execute }, state, calls }
}

const profile = {
  description: "What I do",
  short_description: "Short",
  commands: [{ command: "start", description: "Start" }]
}

describe("applyBotProfile", () => {
  it("writes what differs and says what it wrote", async () => {
    const bot = fakeBot()
    expect(await applyBotProfile(bot.client, profile)).toEqual([
      "description",
      "short_description",
      "commands"
    ])
    expect(bot.state).toMatchObject(profile)
  })

  it("a second run reads and writes nothing", async () => {
    const bot = fakeBot()
    await applyBotProfile(bot.client, profile)
    bot.calls.length = 0
    expect(await applyBotProfile(bot.client, profile)).toEqual([])
    expect(bot.calls.filter((method) => method.startsWith("set_"))).toEqual([])
  })

  it("does not touch, or even read, a field the profile leaves out", async () => {
    const bot = fakeBot()
    expect(await applyBotProfile(bot.client, { name: "Renamed" })).toEqual(["name"])
    expect(bot.calls).toEqual(["get_my_name", "set_my_name"])
    expect(bot.state.name).toBe("Renamed")
  })

  it("uploads the photo only while the bot has none", async () => {
    const photo = { file_content: new Uint8Array([1, 2, 3]), file_name: "avatar.jpg" }
    expect(await applyBotProfile(fakeBot(0).client, { photo })).toEqual(["photo"])
    const withPhoto = fakeBot(1)
    expect(await applyBotProfile(withPhoto.client, { photo })).toEqual([])
    expect(withPhoto.calls).not.toContain("set_my_profile_photo")
  })
})
