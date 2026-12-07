/**
 * @module user
 * The virtual user's side of the chat: everything a human could do in the
 * Telegram client, bound to one emulator's state.
 */
import type { EmulatorState } from "../state/state"
import { tapButton } from "./buttons"
import { chooseInlineResult, sendInlineQuery } from "./inline"
import { deleteMessage, editMessage, react, sendDocument, sendMessage, sendPhoto } from "./messages"
import { widgetRequest } from "./widgets"

export const userActions = (state: EmulatorState) => ({
  sendMessage: sendMessage(state),
  deleteMessage: deleteMessage(state),
  sendPhoto: sendPhoto(state),
  sendDocument: sendDocument(state),
  editMessage: editMessage(state),
  react: react(state),
  tapButton: tapButton(state),
  sendInlineQuery: sendInlineQuery(state),
  chooseInlineResult: chooseInlineResult(state),
  widgetRequest: widgetRequest(state)
})
