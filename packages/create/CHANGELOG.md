# @tsgram/create

## 0.1.1

### Patch Changes

- 51e2c89: Internal restructuring: the source is laid out in folders by concept and split into small functions, now held by lint. The public API and behaviour are unchanged.

## 0.1.0

### Minor Changes

- 2bde880: `npm create @tsgram my-bot`: writes a Telegram bot in TypeScript on tsgram — long polling with `tsx`, or a Cloudflare Worker with a secret-verified webhook — with a vitest test on `@tsgram/emulator`.
