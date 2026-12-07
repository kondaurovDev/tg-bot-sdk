---
name: simulator
description: Look at the website in the iOS simulator's Safari and drive it — open a page on a phone or a tablet, tap, type, read the DOM, screenshot and look at the result. Use after a change to apps/website (docs pages, the landing, styles) or to anything it renders, when asked how something looks on a phone or an iPad, and before asking the author for a screenshot. The playground has checks of its own in the playground-sim skill.
---

# The website in the simulator

`simdeck` (on `PATH`) drives the simulator the author has booted: taps, typing
and screenshots, and Safari through its Web Inspector (`simdeck web`).
`simdeck help` and `simdeck web help` list every command; this page is what
this repo needs of them.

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
  sandbox denies. One `simdeck` call per line, or a few joined with `&&` —
  no pipe, `cd` or loop around it.

## The loop

```sh
URL=http://localhost:<port>/getting-started/quick-start/   # from procdeck status --json
simdeck open "$URL" --device iphone
simdeck web start "$URL" --device iphone --fresh   # --fresh clears cookies and storage
simdeck web wait "h1"
simdeck web tree                                   # what is on the page: role, target, text
simdeck web tap "text=Next"
simdeck web text "h1"
simdeck web eval 'document.documentElement.scrollWidth > innerWidth'   # true: the page overflows sideways
simdeck web shot <scratchpad>/quick-start-iphone.png --max 1200       # then Read the file
simdeck web stop
```

- A target is `#<data-testid>`, `text=<words>` or a CSS selector, and only
  visible elements match. After anything that navigates or loads, `wait` for
  the element the next step needs — not a sleep.
- **Read, then look.** Text, counts and state come from the DOM (`text`,
  `texts`, `count`, `eval`); whether it is laid out right — clipped text,
  spacing, colours — only the screenshot says. Screenshots go to the
  scratchpad, never into the repo.
- **Phone and tablet.** A changed page is looked at on both; say which you
  looked at. `simdeck appearance <light|dark>` switches the system appearance,
  `simdeck rotate` the orientation — put the device back afterwards.
- A session is one tab, kept between calls; end the check with `simdeck web stop`.
- A check that is more than a few calls, or will run again, becomes a script
  in `apps/website/tests/e2e/` over `simdeck.ts` there (one function per
  `simdeck web` command), like `playground.ts`.

## Real touches

`simdeck web tap` is the element's `click()`; `--touch` touches it for real,
which is what a check about a cover or the keyboard over a field needs. Long
presses, double taps and "tap outside" go through AXe
(`/opt/homebrew/bin/axe`), at screen points: the page's client coordinates
plus the web view's offset (62 pt from the top on the iPhone 17 Pro Max,
measure it with a screenshot). Use
`axe touch -x X -y Y --down --up [--delay 0.8] --udid <udid>`: `axe tap` does
not reach Safari's web content. Two AXe calls land several hundred ms apart —
too slow for a double tap.
