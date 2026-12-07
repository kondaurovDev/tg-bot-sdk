---
name: playground-sim
description: Check the website playground in the iOS simulator's Safari — run the smoke test over every example, or drive the page step by step to reproduce a bug and look at it. Use after changing the playground (packages/playground and its examples), the chat (packages/emulator-react), or the emulator and the SDK the playground runs; when asked to check how the playground works on a phone or tablet; and when a playground bug needs reproducing.
---

# The playground in the simulator

The page is driven with `simdeck web`. The `simulator` skill has the setup
(the dev server, the booted simulator, Safari on screen, the sandbox) and the
commands; this one is what is specific to the playground.

## Before

- The playground and its worker import the SDK packages' `dist/` (the
  playground itself is compiled from source): after changing `packages/tsgram`
  or `packages/emulator`, rebuild that package (`../../node_modules/.bin/tsdown`
  in it) before looking.
- The page is the proc's `url` in `procdeck status --json`, which already ends
  in `/playground/`; the smoke test reads it by itself.

## Smoke test

```sh
node apps/website/tests/e2e/playground.ts @ipad            # every example
node apps/website/tests/e2e/playground.ts @ipad rich dice  # some
```

Each example is picked, sent its typical input, and its replies asserted
(buttons, streaming draft, edit in place, reactions, documents), then the
theme toggle and a deep link. A failure prints the check and a screenshot
path. A new example in `packages/playground/examples` gets a case in
`examples` there. It runs outside the sandbox, like `simdeck` itself.

## Step by step

```sh
simdeck web start "$URL" --device ipad --fresh
simdeck web tap "#example-picker" && simdeck web tap '[data-testid="example-option"][data-example="rich.ts"]'
simdeck web wait '[data-testid="chat"][data-bot="running"][data-busy="false"]'
simdeck web type "#chat-input" "/report" && simdeck web key enter
simdeck web tap 'button[data-callback="report:approve"]'
simdeck web texts '[data-testid="message"][data-from="bot"]'
simdeck web shot <scratchpad>/playground.png   # then Read it
simdeck web stop
```

The markup's hooks (`#x` is `[data-testid="x"]`):

- chat: `chat` (`data-bot` idle/running/error, `data-busy` true/false), `chat-input`, `chat-send`, `chat-attach`, `chat-start`, `chat-restart`, `chat-draft`, `chat-typing`
- messages: `message` (`data-from` bot/user, `data-message-id`), `keyboard-button`, `reaction`, `message-menu`; rich message buttons are `button[data-callback="…"]`
- editor: `example-picker` (`data-example` = the active file), `example-search`, `example-option` (`data-example`), `editor`
- header and the rest: `mode-virtual`, `mode-real`, `run`, `connect`, `console-toggle` (`data-errors`), `console-logs`, `console-log` (`data-level`), `toast` (`data-type`)

State lives in React: read it from the DOM — the chat's
`[data-testid="chat"]` carries `data-bot` and `data-busy`, the console's
entries are `[data-testid="console-log"]` (open it with `#console-toggle`).

## The editor's types

Monaco is `window.monaco` on the page. To see what the editor says about a
piece of code, set the model's value and read its own markers a few seconds
later:

```sh
simdeck web eval 'window.monaco.editor.getModels()[0].setValue(`import { createBot } from "tsgram"\nexport default createBot()`)'
simdeck web eval 'JSON.stringify((() => { const m = window.monaco; return m.editor.getModelMarkers({ resource: m.editor.getModels()[0].uri }).map((x) => x.message) })())'
```

Filter by the model's `uri`, as the playground does: without it the list also
holds errors Monaco reports inside the SDK's wrapped declarations ("A
'declare' modifier cannot be used in an already ambient context"), which the
editor never shows. Code importing the names from before 2.0
(`@effect-ak/tg-bot`…) must stay free of errors too.

## Pitfalls

- `text=<words>` matches the Monaco editor too — an example's source holds
  the same words as its buttons and replies. Use the hooks above.
- Safari keeps old worker modules across a reload: after a rebuild, `start
  --fresh` (it also resets the remembered example to Hello, world).
- `wait "#chat"` is true while the bot is still starting; wait for
  `[data-testid="chat"][data-bot="running"][data-busy="false"]` before sending.
- The bottom bar over the editor is Astro's dev toolbar, not the playground.
- Long presses and double taps: "Real touches" in the `simulator` skill.
