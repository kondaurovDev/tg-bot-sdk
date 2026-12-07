/**
 * @module methods-table
 * Every Bot API method the emulator implements, bound to one state. The
 * table is typed against the generated `Api` (`MethodTable`): a handler whose
 * input or result drifts from the real method does not compile.
 */
import type { EmulatorState } from "../state/state"
import { chatMethods } from "./chat"
import type { MethodTable } from "./client"
import { draftMethods } from "./drafts"
import { editMethods } from "./edits"
import { mediaMethods } from "./media"
import { messageMethods } from "./messages"
import { profileMethods } from "./profile"
import { updateMethods } from "./updates"
import { widgetMethods } from "./widgets"

export const makeMethodTable = (state: EmulatorState): MethodTable => ({
  ...updateMethods(state),
  ...messageMethods(state),
  ...editMethods(state),
  ...mediaMethods(state),
  ...draftMethods(state),
  ...chatMethods(state),
  ...profileMethods(state),
  ...widgetMethods(state)
})
