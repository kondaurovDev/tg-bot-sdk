import { describe, expect, it } from "vitest"

import { initialLogs, logsReducer, type LogsState } from "../../src/console/logs"
import type { WorkerEvent } from "../../src/runner/protocol"

describe("logsReducer", () => {
  const apply = (events: WorkerEvent[], state: LogsState = initialLogs) =>
    events.reduce((s, event) => logsReducer(s, { type: "event", event }), state)

  it("counts handle results and failed actions per run", () => {
    const state = apply([
      {
        type: "handle-result",
        updateType: "message",
        status: "handled",
        responseType: "message",
        duration: 2
      },
      { type: "handle-result", updateType: "message", status: "no_handler", duration: 1 },
      { type: "action-error", error: "no such button" }
    ])

    expect(state.stats).toEqual({ handled: 1, ignored: 0, noHandler: 1, errors: 1 })
    expect(state.entries.map((e) => e.text)).toEqual([
      "on_message → handled → message 2ms",
      "on_message → no handler",
      "no such button"
    ])
    expect(logsReducer(state, { type: "new-run" }).stats.handled).toBe(0)
  })

  it("summarizes updates", () => {
    const state = apply([
      {
        type: "update",
        update: {
          update_id: 1,
          message: {
            message_id: 1,
            date: 0,
            chat: { id: 1, type: "private" },
            from: { id: 1, is_bot: false, first_name: "You" },
            text: "/start"
          }
        }
      }
    ])
    expect(state.entries[0]).toMatchObject({ kind: "update", text: "@You: /start" })
  })
})
