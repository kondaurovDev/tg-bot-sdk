# Real touches

`simdeck web tap` is the element's `click()`; `--touch` touches it for real,
which is what a check about a cover or the keyboard over a field needs. Long
presses, double taps and "tap outside" go through AXe
(`/opt/homebrew/bin/axe`), at screen points: the page's client coordinates
plus the web view's offset (62 pt from the top on the iPhone 17 Pro Max,
measure it with a screenshot). Use
`axe touch -x X -y Y --down --up [--delay 0.8] --udid <udid>`: `axe tap` does
not reach Safari's web content. Two AXe calls land several hundred ms apart —
too slow for a double tap.
