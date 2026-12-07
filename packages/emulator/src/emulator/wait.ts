/**
 * @module emulator-wait
 * Waiting for what the bot does: the next event that matches, or the bot's
 * next message. A timeout (5 s by default) turns a bot that never answers
 * into a failed test instead of a hung one.
 */
import type { Message } from "tsgram/api"

import type { EmulatorState } from "../state/state"
import type { EmulatorEvent, WaitOptions } from "./types"

type MessageEvent = Extract<EmulatorEvent, { type: "message" }>

export const nextEvent = (state: EmulatorState) => {
  function wait<E extends EmulatorEvent>(
    match: (event: EmulatorEvent) => event is E,
    options?: WaitOptions
  ): Promise<E>
  function wait(
    match: (event: EmulatorEvent) => boolean,
    options?: WaitOptions
  ): Promise<EmulatorEvent>
  function wait(
    match: (event: EmulatorEvent) => boolean,
    options: WaitOptions = {}
  ): Promise<EmulatorEvent> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        unsubscribe()
        reject(new Error("nextEvent: timed out waiting for a matching event"))
      }, options.timeout ?? 5000)
      const unsubscribe = state.subscribe((event) => {
        if (!match(event)) return
        clearTimeout(timer)
        unsubscribe()
        resolve(event)
      })
    })
  }
  return wait
}

export const nextBotMessage =
  (state: EmulatorState) =>
  async (options?: WaitOptions): Promise<Message> => {
    const isBotMessage = (event: EmulatorEvent): event is MessageEvent =>
      event.type === "message" && event.message.from?.id === state.bot.id
    return (await nextEvent(state)(isBotMessage, options)).message
  }
