export { makeTgBotEmulator } from "./emulator/emulator"
export type {
  TgBotEmulator,
  EmulatorOptions,
  EmulatorEvent,
  EmulatorDraft,
  TapButtonOptions,
  WaitOptions,
  WidgetRequestOptions,
  WidgetRequestOutcome
} from "./emulator/types"
export type { EmulatorFetch } from "./http/handler"
export { parseHtmlText } from "./message/html"
export type { ParsedText } from "./message/html"
export { htmlToRichBlocks, resolveInputRichMessage } from "./message/rich"
export type { RichTextNode } from "./message/rich"
