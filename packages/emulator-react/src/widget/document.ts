/**
 * @module document
 * The widget's iframe document: no network (a Content-Security-Policy), the
 * default styles, and `window.TelegramWidget` — a shim of the runtime
 * Telegram apps provide — talking to the chat over `postMessage`.
 * `request()` reaches the bot through the port; a change of the widget's
 * state arrives as `chatDataChanged` / `publicDataChanged`.
 *
 * What the shim leaves out: the wallet (always `null`), previews and
 * forwards, haptics (no-ops), background requests and rate limits, and the
 * profile's sanitizing of HTML and CSS — the browser renders what it gets.
 */
import type { ChatTheme } from "../state/services"

/** The palette of an incoming bubble, under the keys of Mini Apps' themeParams. */
export const WIDGET_THEMES: Readonly<Record<ChatTheme, Readonly<Record<string, string>>>> = {
  light: {
    bg_color: "#ffffff",
    text_color: "#000000",
    hint_color: "#8a9aa8",
    link_color: "#2481cc",
    button_color: "#2481cc",
    button_text_color: "#ffffff",
    secondary_bg_color: "#f1f3f5",
    accent_text_color: "#2481cc",
    subtitle_text_color: "#8a9aa8",
    destructive_text_color: "#e53935",
    section_bg_color: "#ffffff",
    section_header_text_color: "#2481cc",
    section_separator_color: "#e5e7eb",
    header_bg_color: "#ffffff",
    bottom_bar_bg_color: "#ffffff"
  },
  dark: {
    bg_color: "#182533",
    text_color: "#f5f5f5",
    hint_color: "#7f91a4",
    link_color: "#6ab2f2",
    button_color: "#5288c1",
    button_text_color: "#ffffff",
    secondary_bg_color: "#232e3c",
    accent_text_color: "#6ab2f2",
    subtitle_text_color: "#7f91a4",
    destructive_text_color: "#ef5b5b",
    section_bg_color: "#17212b",
    section_header_text_color: "#6ab2f2",
    section_separator_color: "#2b3a4a",
    header_bg_color: "#17212b",
    bottom_bar_bg_color: "#17212b"
  }
}

export interface WidgetInit {
  colorScheme: ChatTheme
  chatData: string | null
  publicData: string | null
  viewer: { id: number; first_name: string }
}

// Runs in the widget before its own code. Plain ES2020, no imports.
const SHIM = String.raw`(() => {
  const init = __INIT__;
  const handlers = new Map();
  const pending = new Map();
  let nextId = 1;
  let busy = false;
  const post = (message) => parent.postMessage(Object.assign({ __tgWidget: true }, message), "*");
  const fire = (type) => (handlers.get(type) || []).forEach((handler) => {
    try { handler.call(W); } catch (error) { setTimeout(() => { throw error; }); }
  });
  class WidgetRequestError extends Error {
    constructor(code) { super(code); this.name = "WidgetRequestError"; this.code = code; }
  }
  const byteLength = (text) => new TextEncoder().encode(text).length;
  const W = {
    profile: 1,
    isProfileAtLeast: (n) => typeof n === "number" && n <= 1,
    colorScheme: init.colorScheme,
    themeParams: Object.freeze(init.theme),
    isActive: true,
    isPreview: false,
    isForward: false,
    chatType: "private",
    viewer: Object.freeze(init.viewer),
    publicData: init.publicData,
    chatData: init.chatData,
    watchPublicData() {},
    unwatchPublicData() {},
    request(data) {
      if (typeof data !== "string" || byteLength(data) < 1 || byteLength(data) > 64) {
        throw new TypeError("TelegramWidget.request: data must be 1-64 bytes");
      }
      if (busy) return Promise.reject(new WidgetRequestError("BUSY"));
      busy = true;
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        post({ type: "request", id, data });
      });
    },
    copyText(text) { post({ type: "copy", text: String(text) }); },
    openLink(url) { post({ type: "open", url: String(url) }); },
    openTelegramLink(url) { post({ type: "open", url: String(url) }); },
    HapticFeedback: {
      impactOccurred() { return this; },
      notificationOccurred() { return this; },
      selectionChanged() { return this; }
    },
    contentSafeAreaInset: Object.freeze({ top: 0, bottom: 0, left: 0, right: 0 }),
    wallet: null,
    setResizeAnchor() {},
    ready() { post({ type: "ready" }); },
    onEvent(type, handler) {
      if (!handlers.has(type)) handlers.set(type, []);
      handlers.get(type).push(handler);
    },
    offEvent(type, handler) {
      handlers.set(type, (handlers.get(type) || []).filter((h) => h !== handler));
    }
  };
  W.theme = W.colorScheme;
  W.onTheme = (callback) => W.onEvent("themeChanged", callback);
  // The palette as CSS variables on the root, rewritten when the chat's theme changes
  const applyTheme = () => {
    const vars = Object.entries(W.themeParams)
      .map(([key, value]) => "--tg-theme-" + key.replaceAll("_", "-") + ":" + value)
      .join(";");
    const style = document.getElementById("tg-theme");
    if (style) {
      style.textContent = ":root{" + vars + ";--tg-color-scheme:" + W.colorScheme + ";color-scheme:" + W.colorScheme + "}";
    }
  };
  Object.defineProperty(window, "TelegramWidget", { value: W });
  addEventListener("message", (event) => {
    const m = event.data;
    if (!m || m.__tgWidgetHost !== true) return;
    if (m.type === "answer") {
      const request = pending.get(m.id);
      pending.delete(m.id);
      busy = false;
      if (!request) return;
      if (m.ok) request.resolve({ result: m.result });
      else request.reject(new WidgetRequestError(m.code));
    } else if (m.type === "theme") {
      W.colorScheme = m.colorScheme;
      W.theme = m.colorScheme;
      W.themeParams = Object.freeze(m.theme);
      applyTheme();
      fire("themeChanged");
    } else if (m.type === "data") {
      const chatChanged = m.chatData !== W.chatData;
      const publicChanged = m.publicData !== W.publicData;
      W.chatData = m.chatData;
      W.publicData = m.publicData;
      if (chatChanged) fire("chatDataChanged");
      if (publicChanged) fire("publicDataChanged");
    }
  });
  const report = () => {
    const body = document.body;
    if (!body) return;
    const style = getComputedStyle(body);
    const height = body.getBoundingClientRect().height + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
    post({ type: "size", height: Math.ceil(height) });
  };
  addEventListener("DOMContentLoaded", () => { new ResizeObserver(report).observe(document.body); report(); });
})();`

const themeStyle = (scheme: ChatTheme) => {
  const vars = Object.entries(WIDGET_THEMES[scheme])
    .map(([key, value]) => `--tg-theme-${key.replaceAll("_", "-")}:${value}`)
    .join(";")
  return `:root{${vars};--tg-color-scheme:${scheme};color-scheme:${scheme}}`
}

// Approximates the default stylesheet Telegram apps put under a widget's own
const DEFAULT_STYLES = `html,body{background:transparent}
body{display:flow-root;margin:8px 12px;font:15px/1.35 system-ui,sans-serif;color:var(--tg-theme-text-color)}
a{color:var(--tg-theme-link-color)}
button{font:inherit;padding:6px 14px;border:0;border-radius:8px;background:var(--tg-theme-button-color);color:var(--tg-theme-button-text-color);cursor:pointer}
button:disabled{opacity:.6;cursor:default}`

// No network: the widget is offline, as in Telegram
const CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"

/** The iframe's document: the policy, the default styles, the shim, then the widget. */
export const widgetDocument = (html: string, init: WidgetInit): string => {
  // JSON in a script: "<" escaped, so no "</script>" can end it early
  const initJson = JSON.stringify({ ...init, theme: WIDGET_THEMES[init.colorScheme] }).replaceAll(
    "<",
    "\\u003c"
  )
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
    `<style id="tg-theme">${themeStyle(init.colorScheme)}</style>`,
    `<style>${DEFAULT_STYLES}</style>`,
    `<script>${SHIM.replace("__INIT__", initJson)}</script>`,
    `</head><body>${html}</body></html>`
  ].join("")
}

export type FrameMessage =
  | { type: "size"; height: number }
  | { type: "ready" }
  | { type: "request"; id: number; data: string }
  | { type: "copy"; text: string }
  | { type: "open"; url: string }

/** A message from the shim, checked: the iframe runs the bot's code. */
export const readFrameMessage = (data: unknown): FrameMessage | undefined => {
  if (typeof data !== "object" || data === null) return undefined
  if (Reflect.get(data, "__tgWidget") !== true) return undefined
  const type: unknown = Reflect.get(data, "type")
  const height: unknown = Reflect.get(data, "height")
  const id: unknown = Reflect.get(data, "id")
  const text: unknown =
    Reflect.get(data, "data") ?? Reflect.get(data, "text") ?? Reflect.get(data, "url")
  if (type === "size" && typeof height === "number") return { type, height }
  if (type === "ready") return { type }
  if (type === "request" && typeof id === "number" && typeof text === "string") {
    return { type, id, data: text }
  }
  if (type === "copy" && typeof text === "string") return { type, text }
  if (type === "open" && typeof text === "string") return { type, url: text }
  return undefined
}
