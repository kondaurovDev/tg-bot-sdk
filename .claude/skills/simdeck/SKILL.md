---
name: simdeck
description: See the website working in the iOS simulator's Safari with simdeck — open a docs page or the playground on a phone or a tablet, tap, type, read the DOM, screenshot and look. Use after a change to apps/website, the playground (packages/playground and its examples), the chat (packages/emulator-react) or the emulator and the SDK the playground runs; when asked how something looks or works on a phone or an iPad; to run the playground's smoke test or reproduce a playground bug; and before asking the author for a screenshot.
---

# The website in the simulator, driven with simdeck

`simdeck` (on `PATH`) drives the simulator the author has booted: taps, typing
and screenshots, and Safari through its Web Inspector (`simdeck web`).
`simdeck help` and `simdeck web help` list every command. Read this page,
then the one file of what you are checking:

| Checking                                                            | Read                             |
| ------------------------------------------------------------------- | -------------------------------- |
| a page of the site (docs, the landing): how it looks, how it reacts | [`pages.md`](pages.md)           |
| the playground: the smoke test, a bug step by step, the editor      | [`playground.md`](playground.md) |
| the whole site: what is wrong or weak, a pass over every section    | [`review.md`](review.md)         |
| a long press, a double tap, a tap outside an element                | [`touches.md`](touches.md)       |

## Before

- **The dev server** is the procdeck proc `website`: `procdeck up --no-open`,
  then the page's address is the proc's `url` in `procdeck status --json`.
  Astro's `dev` daemonizes, so the proc shows `exited 0` while the server runs.
  If the URL answers 502, `procdeck restart website`; if the proc's log says
  "Dev server already running", a daemon from an earlier deck is still alive:
  `./node_modules/.bin/astro dev stop` in `apps/website`, then restart.
- **A booted simulator**: `simdeck devices`. With several booted, every call
  names one: `--device ipad`, `--device iphone` (a UDID, a name or a part of it).
- **Safari on screen.** `simdeck web start` takes the tab Safari shows. When it
  answers "the session's tab is not on screen" or "Safari did not connect to
  the Web Inspector", bring Safari forward first: `simdeck open <url> --device …`.
- **Outside the sandbox.** `simdeck` talks to CoreSimulator, which the Bash
  sandbox denies, so `.claude/settings.json` excludes `simdeck *` and the
  smoke test from it. The exclusion matches the plain command only: one
  `simdeck` call per line, or a few joined with `&&` — no pipe, `cd` or loop
  around it.

## How to call

- A target is `#<data-testid>`, `text=<words>` or a CSS selector, and only
  visible elements match. After anything that navigates or loads, `wait` for
  the element the next step needs — not a sleep.
- **Read, then look.** Text, counts and state come from the DOM (`text`,
  `texts`, `count`, `eval`); whether it is laid out right — clipped text,
  spacing, colours — only the screenshot says. Screenshots go to the
  scratchpad, never into the repo.
- A session is one tab, kept between calls; end the check with `simdeck web stop`.
- A check that is more than a few calls, or will run again, becomes a script
  in `apps/website/tests/e2e/` over `simdeck.ts` there (one function per
  `simdeck web` command), like `playground.ts`.
