/**
 * @module methods-files
 * The upload store's door: media sent with bytes is registered, so a later
 * `get_file` / `client.getFile` round-trips the actual bytes; other inputs
 * get stub file descriptors.
 */
import type { File as TgFile, GetFileInput } from "tsgram/api"

import { isFileContent } from "../message/outgoing"
import { EmulatorApiError } from "../state/errors"
import type { EmulatorState } from "../state/state"

export interface StoredFile {
  file_id: string
  file_name?: string
  file_size?: number
}

const registerBytes = (
  state: EmulatorState,
  content: Uint8Array,
  file_name: string
): StoredFile => ({
  file_id: state.registerUpload({ content, file_name }),
  file_name,
  file_size: content.byteLength
})

/**
 * Register the payload (when it carries bytes) and mint a file descriptor.
 * A `Blob` is read, like the client sends it; a `File` keeps its name.
 */
export const storeFile = async (
  state: EmulatorState,
  media: unknown,
  fallbackName: string
): Promise<StoredFile> => {
  if (isFileContent(media)) return registerBytes(state, media.file_content, media.file_name)
  if (media instanceof Blob) {
    const name = media instanceof File && media.name ? media.name : fallbackName
    return registerBytes(state, new Uint8Array(await media.arrayBuffer()), name)
  }
  if (typeof media === "string") {
    // an existing file_id or a URL — pass it through
    return { file_id: media, file_name: fallbackName }
  }
  return { file_id: `emu-file-${state.nextFileId++}`, file_name: fallbackName }
}

export const getFile =
  (state: EmulatorState) =>
  (input: GetFileInput): TgFile => {
    const upload = state.uploads.get(input.file_id)
    if (!upload) {
      throw new EmulatorApiError(400, "Bad Request: file not found in the emulator")
    }
    return {
      file_id: input.file_id,
      file_unique_id: `${input.file_id}-u`,
      file_size: upload.content.byteLength,
      // `<file_id>/<name>`: the HTTP mode serves the bytes under /file/bot<token>/<file_path>
      file_path: `${input.file_id}/${upload.file_name}`
    }
  }
