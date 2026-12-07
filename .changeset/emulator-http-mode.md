---
"@tsgram/emulator": minor
---

The emulator over HTTP, for a bot built on any library. `serve(emulator)` from the new `@tsgram/emulator/node` entry puts it on a local port and answers `/bot<token>/<method>` the way `api.telegram.org` does: JSON, urlencoded and multipart bodies (files and `attach://` included), the `{ ok, result }` envelope, the error code as the HTTP status, and file downloads under `/file/bot<token>/<file_path>`. Point grammY's or Telegraf's API root at `server.url`; both are tested against it. `emulator.fetch` is the same server as a function shaped like the global `fetch`, for a client that takes a custom one.

`delete_webhook` and `get_webhook_info` are emulated (polling libraries call `delete_webhook` on start), and `get_file` now returns `file_path` as `<file_id>/<file_name>`.
