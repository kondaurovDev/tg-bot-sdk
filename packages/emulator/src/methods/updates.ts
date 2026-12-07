/**
 * @module api-updates
 * `get_updates` with real long-poll semantics: an empty queue holds the
 * request until an update is pushed or the timeout elapses; `offset`
 * confirms (drops) delivered updates. There is never a webhook: the
 * webhook methods answer as if none was set, since grammY and Telegraf
 * call `delete_webhook` before they start polling.
 */
import type { DeleteWebhookInput, GetUpdatesInput, Update, WebhookInfo } from "tsgram/api"

import type { EmulatorState } from "../state/state"

export const updateMethods = (state: EmulatorState) => ({
  get_updates: async (input: GetUpdatesInput): Promise<Update[]> => {
    const { offset } = input
    if (offset !== undefined && offset >= 0) {
      state.pendingUpdates = state.pendingUpdates.filter((u) => u.update_id >= offset)
    }
    if (state.pendingUpdates.length === 0 && input.timeout && input.timeout > 0) {
      await state.waitForUpdate(input.timeout)
    }
    return state.pendingUpdates.slice(0, input.limit ?? 100)
  },
  delete_webhook: (input: DeleteWebhookInput): boolean => {
    if (input.drop_pending_updates) state.pendingUpdates = []
    return true
  },
  get_webhook_info: (): WebhookInfo => ({
    url: "",
    has_custom_certificate: false,
    pending_update_count: state.pendingUpdates.length
  })
})
