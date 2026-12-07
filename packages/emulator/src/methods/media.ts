/**
 * @module methods-media
 * Media send methods. A file with bytes is stored (`files.ts`); the message
 * gets a descriptor with plausible defaults for what the emulator does not
 * measure (dimensions, duration).
 */
import type {
  Message,
  SendAnimationInput,
  SendAudioInput,
  SendContactInput,
  SendDiceInput,
  SendDocumentInput,
  SendLocationInput,
  SendPhotoInput,
  SendStickerInput,
  SendVideoInput,
  SendVoiceInput
} from "tsgram/api"

import { captionFields, outgoingBase } from "../message/outgoing"
import type { EmulatorState } from "../state/state"
import { getFile, storeFile, type StoredFile } from "./files"

type MediaInput = Parameters<typeof outgoingBase>[1]

const sendMedia = (state: EmulatorState, input: MediaInput, fields: Partial<Message>): Message => {
  state.clearDraft()
  return state.storeMessage({ ...outgoingBase(state, input), ...captionFields(input), ...fields })
}

/** A send method for one kind of file: store it, then describe it on the message. */
const fileSender =
  <I extends MediaInput>(
    pick: (input: I) => unknown,
    fallbackName: string,
    describe: (
      file: StoredFile,
      ids: { file_id: string; file_unique_id: string }
    ) => Partial<Message>
  ) =>
  (state: EmulatorState) =>
  async (input: I): Promise<Message> => {
    const file = await storeFile(state, pick(input), fallbackName)
    const ids = { file_id: file.file_id, file_unique_id: `${file.file_id}-u` }
    return sendMedia(state, input, describe(file, ids))
  }

const sizeOf = (file: StoredFile) =>
  file.file_size !== undefined ? { file_size: file.file_size } : {}

export const sendPhoto = fileSender<SendPhotoInput>(
  (input) => input.photo,
  "photo.jpg",
  (file, ids) => ({ photo: [{ ...ids, width: 800, height: 600, ...sizeOf(file) }] })
)

export const sendDocument = fileSender<SendDocumentInput>(
  (input) => input.document,
  "file.bin",
  (file, ids) => ({
    document: { ...ids, ...(file.file_name ? { file_name: file.file_name } : {}), ...sizeOf(file) }
  })
)

export const sendVideo = fileSender<SendVideoInput>(
  (input) => input.video,
  "video.mp4",
  (_file, ids) => ({ video: { ...ids, width: 1280, height: 720, duration: 0 } })
)

export const sendAudio = fileSender<SendAudioInput>(
  (input) => input.audio,
  "audio.mp3",
  (_file, ids) => ({ audio: { ...ids, duration: 0 } })
)

export const sendVoice = fileSender<SendVoiceInput>(
  (input) => input.voice,
  "voice.ogg",
  (_file, ids) => ({ voice: { ...ids, duration: 0 } })
)

export const sendAnimation = fileSender<SendAnimationInput>(
  (input) => input.animation,
  "animation.mp4",
  (_file, ids) => ({ animation: { ...ids, width: 480, height: 480, duration: 0 } })
)

export const sendSticker = fileSender<SendStickerInput>(
  (input) => input.sticker,
  "sticker.webp",
  (_file, ids) => ({
    sticker: {
      ...ids,
      type: "regular",
      width: 512,
      height: 512,
      is_animated: false,
      is_video: false
    }
  })
)

export const sendDice =
  (state: EmulatorState) =>
  (input: SendDiceInput): Message =>
    sendMedia(state, input, {
      dice: { emoji: input.emoji ?? "🎲", value: 1 + Math.floor(Math.random() * 6) }
    })

export const sendLocation =
  (state: EmulatorState) =>
  (input: SendLocationInput): Message =>
    sendMedia(state, input, { location: { latitude: input.latitude, longitude: input.longitude } })

export const sendContact =
  (state: EmulatorState) =>
  (input: SendContactInput): Message =>
    sendMedia(state, input, {
      contact: {
        phone_number: input.phone_number,
        first_name: input.first_name,
        ...(input.last_name ? { last_name: input.last_name } : {})
      }
    })

export const mediaMethods = (state: EmulatorState) => ({
  send_photo: sendPhoto(state),
  send_document: sendDocument(state),
  send_video: sendVideo(state),
  send_audio: sendAudio(state),
  send_voice: sendVoice(state),
  send_animation: sendAnimation(state),
  send_sticker: sendSticker(state),
  send_dice: sendDice(state),
  send_location: sendLocation(state),
  send_contact: sendContact(state),
  get_file: getFile(state)
})
