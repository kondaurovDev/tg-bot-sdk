/**
 * @module profile
 * The bot's public profile, kept as data and applied on deploy.
 */
import type { BotCommand } from "../api/index"

import type { TgBotClient } from "./client"
import type { FileContent } from "./execute"

/** What Telegram shows of a bot before anyone writes to it. Fields left out are not touched. */
export interface BotProfile {
  /** The bot's name, up to 64 characters */
  name?: string
  /** The empty chat ("What can this bot do?"), up to 512 characters */
  description?: string
  /** The profile page and shared links, up to 120 characters */
  short_description?: string
  /** The "/" menu */
  commands?: readonly BotCommand[]
  /**
   * The profile photo, uploaded only while the bot has none: Telegram has no
   * way to compare photos, and an upload on every deploy would pile them up.
   * To replace it, remove the current one in \@BotFather and apply again.
   */
  photo?: FileContent | Blob
  /** The language the texts and commands are for; the default ones when left out */
  language_code?: string
}

export type BotProfileField = "name" | "description" | "short_description" | "commands" | "photo"

type ProfileClient = Pick<TgBotClient, "execute">

const sameCommands = (a: readonly BotCommand[], b: readonly BotCommand[]) =>
  a.length === b.length &&
  a.every((c, i) => c.command === b[i]?.command && c.description === b[i]?.description)

/** Each step reads a value and writes it only when it differs; `true` when it wrote. */
type Step = (client: ProfileClient, language: { language_code?: string }) => Promise<boolean>

const stepsOf = (profile: BotProfile): [BotProfileField, Step][] => {
  const { name, description, short_description, commands, photo } = profile
  const steps: [BotProfileField, Step | undefined][] = [
    [
      "name",
      name === undefined
        ? undefined
        : async (client, language) => {
            if ((await client.execute("get_my_name", language)).name === name) return false
            await client.execute("set_my_name", { name, ...language })
            return true
          }
    ],
    [
      "description",
      description === undefined
        ? undefined
        : async (client, language) => {
            const current = await client.execute("get_my_description", language)
            if (current.description === description) return false
            await client.execute("set_my_description", { description, ...language })
            return true
          }
    ],
    [
      "short_description",
      short_description === undefined
        ? undefined
        : async (client, language) => {
            const current = await client.execute("get_my_short_description", language)
            if (current.short_description === short_description) return false
            await client.execute("set_my_short_description", { short_description, ...language })
            return true
          }
    ],
    [
      "commands",
      commands === undefined
        ? undefined
        : async (client, language) => {
            if (sameCommands(await client.execute("get_my_commands", language), commands)) {
              return false
            }
            await client.execute("set_my_commands", { commands: [...commands], ...language })
            return true
          }
    ],
    [
      "photo",
      photo === undefined
        ? undefined
        : async (client) => {
            const me = await client.execute("get_me", {})
            const photos = await client.execute("get_user_profile_photos", {
              user_id: me.id,
              limit: 1
            })
            if (photos.total_count > 0) return false
            // A file nested in the call's object: the client uploads it as its
            // own part and sends `attach://…` in its place
            await client.execute("set_my_profile_photo", { photo: { type: "static", photo } })
            return true
          }
    ]
  ]
  return steps.flatMap(([field, step]) =>
    step ? [[field, step] satisfies [BotProfileField, Step]] : []
  )
}

/**
 * Bring the bot's profile in line with `profile` and return what was changed.
 *
 * Each value is read first and written only when it differs: Telegram
 * rate-limits these setters, and a deploy that changes nothing should change
 * nothing. Call it where the webhook is registered, or from a deploy script.
 *
 * Throws `TgBotClientError` when Telegram refuses a call.
 *
 * ```ts
 * const changed = await applyBotProfile(client, {
 *   short_description: "Books a table in two taps",
 *   commands: [{ command: "start", description: "Open the menu" }]
 * })
 * // ["short_description", "commands"] the first time, [] after that
 * ```
 */
export const applyBotProfile = async (
  client: ProfileClient,
  profile: BotProfile
): Promise<BotProfileField[]> => {
  const language =
    profile.language_code === undefined ? {} : { language_code: profile.language_code }
  const changed: BotProfileField[] = []
  for (const [field, step] of stepsOf(profile)) {
    if (await step(client, language)) changed.push(field)
  }
  return changed
}
