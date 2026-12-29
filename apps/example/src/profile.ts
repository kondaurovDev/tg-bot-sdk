/**
 * The demo bot's public profile — what Telegram shows before anyone writes to
 * it: the short description on the profile and in shared links, the
 * description in an empty chat ("What can this bot do?"), and the "/" menu.
 * The Worker's /setup route applies it on every deploy.
 *
 * The profile photo (`assets/avatar.jpg`, rendered from `assets/avatar.svg`)
 * is uploaded only while the bot has none: Telegram has no way to compare it,
 * and a new upload on every deploy would pile up photos. To replace it,
 * remove the current one in @BotFather and deploy again.
 */
import { applyBotProfile as applyProfile } from "tsgram/client"
import type { BotProfileField, TgBotClient } from "tsgram/client"
import type { BotCommand } from "tsgram/api"

import { GITHUB_URL, HOME_COMMAND_LIST } from "./bots/home"

export const BOT_PROFILE = {
  /** Profile page and shared links, up to 120 characters. */
  short_description: "Live demo of tsgram, a type-safe Telegram bot SDK for TypeScript.",
  /** The empty chat, up to 512 characters. */
  description: [
    "I'm the live demo of tsgram, a type-safe Telegram bot SDK for TypeScript.",
    "",
    "Send /demo and pick one: tic-tac-toe in a widget, a reply streamed like an AI assistant, inline-keyboard screens, a file built in memory, the raw JSON of any message. /id tells a chat its ID. Type @ and my name in any chat to share a code snippet.",
    "",
    "I run on Cloudflare Workers and remember only which demo each chat picked, for 30 days.",
    "",
    `Source: ${GITHUB_URL}`
  ].join("\n"),
  commands: HOME_COMMAND_LIST satisfies BotCommand[]
}

/**
 * Bring the bot's profile in line with {@link BOT_PROFILE}. The SDK reads each
 * value first and writes it only when it differs — Telegram rate-limits these
 * setters, and a deploy that changes nothing should change nothing. Returns
 * what was updated.
 */
export const applyBotProfile = (
  client: TgBotClient,
  options: { photo?: Uint8Array<ArrayBuffer> } = {}
): Promise<BotProfileField[]> =>
  applyProfile(client, {
    ...BOT_PROFILE,
    ...(options.photo ? { photo: { file_content: options.photo, file_name: "avatar.jpg" } } : {})
  })
