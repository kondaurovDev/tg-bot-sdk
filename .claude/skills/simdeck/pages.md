# A page of the site

Any page the dev server serves: the docs, the landing, the API reference.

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

- **Phone and tablet.** A changed page is looked at on both; say which you
  looked at. `simdeck appearance <light|dark>` switches the system appearance,
  `simdeck rotate` the orientation — put the device back afterwards.
- **Sideways overflow** is the `eval` above: a table or a code block wider
  than a phone's screen should scroll inside itself, not move the page.
