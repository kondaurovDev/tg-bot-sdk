# A review of the site

A pass over the whole site as a visitor sees it, to find what is wrong or
weak — not a check of one change (that is [`pages.md`](pages.md)). Asked for
as "look the site over", "what is off", "review the docs", and worth doing
after a change that touches every page: a rename, a new landing, a Starlight
upgrade.

## What to walk

The dev server's pages, in a visitor's order. The list is the sidebar in
`apps/website/astro.config.ts`; read it there, it changes.

1. The landing (`/`): the hero, every section, the footer.
2. Getting Started, page by page, following the "Next" links.
3. The guides.
4. One method page and one type page of the API reference, with the "try it"
   widget opened; the two index pages.
5. The FAQ.
6. `/playground` — only that it opens and one example answers; the rest is
   the smoke test in [`playground.md`](playground.md).
7. `/llms.txt`, and a page that does not exist (the 404).

Each page on the tablet and on the phone; the landing and one docs page also
in the dark appearance and, on the tablet, rotated. Put the device back.

## What to look for

On every page: `simdeck web tree` for what is there, the sideways-overflow
`eval` from `pages.md`, then a screenshot — and look at it.

- **Layout**: clipped or overlapping text, a table or code block that moves
  the page sideways, uneven spacing between sections, a button or link too
  small to tap, an empty band where content should be.
- **Dark appearance**: text or an icon that disappears, an image with a white
  box around it.
- **Words**: what the page promises in its first screen and whether the rest
  keeps it; a name that changed elsewhere and not here (packages, imports,
  install lines, versions, counts); the same thing said twice; a claim about
  another library that can be checked and is wrong.
- **Code**: the examples compile against the real package. Pull every
  ` ```ts ` block of the guide pages into files under a package that depends
  on `tsgram` and `@tsgram/emulator` (`packages/e2e/src/`), run its `tsc`,
  then delete the files. "Cannot find name" is a fragment, not a bug; a wrong
  property, argument or literal type is. A claim about the runtime (which
  Node.js, which methods the emulator has) is checked against the source.
- **Paths**: every link in the header, the footer and the landing answers;
  "Next" and "Previous" lead where the sidebar says; an install line can be
  copied and is the real one.
- **Positioning**: after the first screen of the landing, can a stranger say
  what this is, who it is for and what it does that is its own. The site
  describes tsgram, not other libraries: no comparison tables, no swipes at
  "heavy middleware" and the like (the author's call, December 2026).

`simdeck web eval` over all links at once finds dead ones faster than
tapping: collect `a[href]`, `fetch` each with `method: "HEAD"`, return those
that do not answer 200.

## What to do with what you find

- **A defect** — broken layout, a dead link, a stale name, a wrong fact — is
  fixed in the same pass and looked at again on the device it was seen on.
- **A matter of taste or of positioning** — a different headline, a section
  to drop or add, a new order — goes to the author as a proposal, with the
  screenshot and the reason. Not changed until they agree.

Report both as one list, the worst first: the page, the device, what is
wrong, what was done or is proposed. Say which pages and devices were not
looked at.
