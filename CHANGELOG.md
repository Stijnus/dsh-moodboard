# Changelog

## Unreleased

## 0.4.10 — 2027-01-01

### Fixed

- **My Plugins → Latest release:** the Host version route now reads the installed
  `package.json` version on every request instead of the version captured when the
  Host module loaded, and a cached npm answer re-evaluates the status when that
  version changes. A version bump in a linked checkout — or a release published
  without reloading the plugin — no longer shows **Update available** for a copy
  that is already current.

## 0.4.9 — 2027-01-01

### Added

- **A real Settings tab and version check on the Moodboard plugin page.** The
  bundle now registers `plugins.bundle.config` for `dsh-moodboard`, showing
  the source configuration (the Mobbin API key saved to
  `<DSH_HOME>/moodboard/sources.json`, with `MOBBIN_API_KEY` still winning and
  the saved key never echoed back) through the new owner-only
  `GET/POST /moodboard/api/settings` route. The right-hand **Version
  information** rail gains a **Latest release** card mounted with a react-dom
  portal: it calls the new owner-only `GET /moodboard/api/version` route
  (5-minute success cache, `?refresh=1` bypass, npm registry with npmmirror
  fallback), shows the latest version, status and last-checked time, offers
  **Check again**, and links to the GitHub release when an update exists. No
  version card is added to the main column. `lib/version-check.js` is now
  published in the package `files`.

## 0.4.8 — 2026-12-29

### Changed

- Support DeepSeek Harness 0.4.0-rc.1: `engines.dsh` now accepts
  `>=0.4.0-rc.1 <0.5.0-0`. No runtime code change was needed; the plugin loads
  on 0.4.0-rc.1.

## 0.4.7 — 2026-12-17

### Fixed

- **The Moodboard opens on Harness 0.3.x again.** The HTTP route now declares
  `auth: 'required'` and uses the owner Peer that WebServer admits, instead of
  calling `ctx.connection.admit()` from the handler. On DSH 0.3.x that call
  read the nested `connection.authentication` service through the Cordis proxy
  and threw `cannot get property "connection.authentication" without inject`,
  so every `GET /moodboard/api/state` returned 500 `storage-failed`. The
  handler no longer repeats admission. DSH 0.2.x, whose WebServer has no
  per-route admission and passes no Peer, still falls back to the injected
  `ctx.connection.admit()`.
- **Regression coverage through a real Cordis proxy.** Added
  `test/cordis-injection.test.mjs` (using `@deepseek-ai/cordis` as a dev
  dependency) and a WebServer-peer unit test. The 0.3.x cases fail on the old
  code with that exact Cordis error and pass with the fix; another test covers
  the 0.2.x admission fallback.

## 0.4.6 — 2026-12-13

### Fixed

- **Installs on Harness 0.3.x again.** `engines.dsh` read `>=0.2.1-rc.3
  <0.3.0-0`, which excludes `0.3.0-rc.1` and every later Harness release, so the
  plugin was shown as incompatible on the current app. The range is now
  `>=0.2.1-rc.3 <0.4.0-0` and the package installs and updates normally.

## 0.4.5 — 2026-12-06

### Changed

- **The page follows the harness theme.** Surfaces, borders, radii, shadows and
  the accent now resolve from the Harness design tokens (`--dsw-alias-*`,
  `--dsw-radius-*`, `--dsw-font-family`, `--ds-ease-in-out`) instead of the
  plugin's own warm palette, so the page matches the surrounding chrome in both
  light and dark.
- **The coral accent is gone.** Primary actions, icons and focus rings use
  `--dsw-alias-brand-primary`, which is monochrome by design — near-black in
  light, near-white in dark — so colour stays reserved for state. The page no
  longer overrides `--dsw-alias-brand-primary`,
  `--dsw-alias-button-primary-fill`, `--dsw-alias-button-primary-hover` or
  `--dsw-alias-label-primary-inverted`.
- **Rounded type and off-scale corners replaced.** `--mb-font` resolves to
  `--dsw-font-family` instead of the rounded `ui-rounded` stack, and every
  radius snaps to the harness scale (4/8/12/16/20) instead of 18px and 22px.
  Monospace keys use `--ds-font-family-code`.

## 0.4.4 — 2026-11-22

### Changed

- **Thumbnails load directly.** Gallery cards, the style-guide strip, the
  inspector preview and the lightbox now use `<img src>` on the versioned image
  URL (native lazy loading, async decoding, browser HTTP cache) instead of
  fetching every image into a blob. A live DeepSeek Harness web profile admits
  these same-origin requests with the owner session cookie. If a direct load
  ever fails, that image falls back to the previous authenticated
  fetch-and-blob path automatically.

### Verified

- 0.4.3 installed from npm into a throwaway web profile: panel uploads (small
  PNG stored unchanged, 2400 px PNG stored as 1600 px PNG, JPEG sent
  unchanged), live sync of API writes, pin/tag/notes PATCH, active and query,
  link import with a blocked `localhost` link, duplicate detection by link and
  by image bytes, lightbox, bulk bar, delete, and the board surviving a full
  Harness restart. The agent tool was not exercised (no model configured in the
  throwaway profile). See `docs/LIVE-TEST.md`.

## 0.4.3 — 2026-11-22

### Changed

- **Faster imports.** Links and Mobbin/Are.na result images are fetched 4 at
  a time (results keep their order). Links and discovery results already on
  the board are skipped before any fetch or image download, and an import of
  the same image bytes under another URL is reported as a duplicate (attachments
  are content-addressed). A page whose first preview image fails falls back to
  its next candidate; page titles decode with the page's declared charset; the
  head-only scan skips the body when a preview image is declared up front. The
  user-agent marker now follows the package version.
- **Lighter client.** Mutations apply the host's response locally and adopt
  its new `revision` instead of re-reading the whole board (one silent read only
  when another write landed in between); uploading 20 files no longer reads
  `/api/state` 20 times. Pin toggles are optimistic. With the panel closed the
  revision poll checks every 30 s instead of every 3 s. Gallery cards are a
  memoized component, unchanged images keep their identity across refreshes,
  derived lists are memoized, the composer control subscribes to its two counts
  only, and the stylesheets are injected into `document.head` once. Thumbnail
  blob URLs are released when far off screen and capped at 48 unused entries.
- The image preview (lightbox) is now its own `Lightbox` component that owns
  its focus handling, keyboard navigation and image URL; `MoodboardPage` keeps
  only which image is open and returns focus to the opener on close.
- The multi-selection toolbar is now its own `BulkBar` component that owns its
  tag input, tag error and delete confirmation; they reset when the selection
  drops below two images (previously only when it was cleared).
- **Uploads keep quality.** Images that already fit 1600 px and 8 MiB upload
  unchanged (crisp screenshot text, GIF animation kept); larger PNGs downscale
  losslessly. Encoding uses `canvas.toBlob` + `FileReader` instead of
  `toDataURL`.
- Every mutation response now includes `revision` and `updatedAt`.
- CI and release workflows use `actions/checkout@v7` and `actions/setup-node@v7`
  (Node 24 runtime), clearing GitHub's Node 20 deprecation warning.
- README describes the new upload, duplicate and live-sync behaviour.

### Fixed

- **DNS rebinding.** Link capture and discovery checked a hostname's DNS
  answer, then let `fetch` resolve it again for the connection, so a host could
  pass the check with a public address and connect to a private one. The
  default transport is now a small `node:http`/`node:https` client whose socket
  lookup rejects private and reserved addresses, so the connected address is
  the validated one. Redirects stay manual; gzip, deflate and brotli bodies are
  decoded with the read caps applied to decoded bytes.
- The `moodboard` tool presented `import` as a read-only call although it
  fetches the network, reads local files and writes the board. It now reports
  `kind: 'other'` for `import`; every other action stays `read`.
- Uploads, replaces and imports stored image bytes while holding the board's
  write lock, so a slow save (or a 20-image import) queued every other edit
  behind it. Bytes are now stored first; the write lock only commits, and it
  re-checks capacity, the replace target and `sourceUrl` duplicates against
  writes that landed meanwhile.

## 0.4.2 — 2026-10-31

### Fixed

- npm's README extraction selected `README.zh-CN.md` because both root READMEs
  matched its lookup, so the package page showed the Chinese README without the
  new screenshots. Rename the Chinese file to `README-zh-CN.md` (links stay
  root-relative) so npm publishes `README.md` as the package README. The
  English README with the live 0.4 panel, dialog and inspector captures is now
  the one npm renders. Packaging/documentation fix only; no runtime or API
  changes.

## 0.4.1 — 2026-10-31

### Changed

- Documentation-only release. The README now documents the Warm Sand Studio
  panel, the redesigned **Add references** dialog and reference inspector, the
  current tool and HTTP surface, the limits, and the corrected CLI / bundle
  enablement and provenance details. The panel, dialog and inspector
  screenshots were re-captured from the running app and show the live
  10-image / 5-pinned board. The Chinese README received the same UI update.
  No runtime, API or client-UI code changed from 0.4.0.

## 0.4.0 — 2026-10-31

### Changed

- **Panel redesign.** The client UI now uses a warm sand canvas, white cards,
  one coral accent, deep warm ink, 18px cards / 22px dialogs / 12px inputs and
  pill controls, translated from the pinned style guide into the harness theme
  tokens. Light and dark both derive from `--dsw-alias-*`, so the host chrome is
  untouched and no theme hook is needed. See `docs/UI-REDESIGN.md`.
- **Add references dialog.** New graded header (coral link badge, subtitle),
  icon segmented tabs, live `n / 20` link counter, a proper pin setting row with
  explanation, and a sticky footer with `Close` plus the right-most coral
  primary. Discover and result states share the same surface; the dialog grows
  to 680px / 88vh so the pin row is visible without scrolling.
- **Reference inspector.** Kicker row with a solid coral style-guide pill,
  16:10 preview, section labels with trailing rules (Details, Metadata, Style
  guide, Manage), copy/paste metadata actions with icons, a grouped move pair,
  borderless Remove, and a sticky footer whose disabled Save reads as inactive
  rather than broken.
- **Panel surfaces.** Header mark, active-style-guide hero, toolbar (search and
  filter chips now share one row), gallery cards, tag chips, empty state,
  lightbox, tag-merge dialog and bulk bar all share the new tokens; reduced
  motion, focus rings and contrast were checked (coral-600 text on white is
  5.0:1).
- New en/zh strings for the dialog subtitle, link counter, pin hint, inspector
  section labels, style-guide badge and pin hint; key parity is covered by the
  existing locale test.
- Verification: a real-render harness under `verification/harness/` executes
  the actual `client.js` under a stubbed host and captures light/dark page,
  dialog, inspector and dialog states; `verification/redesign/` holds the
  standalone Warm Sand Studio preview used to steer the design.


## 0.3.1 — 2026-10-31

### Changed

- Release housekeeping only: republishes 0.3.0's inspiration-intake work from
  the corrected `main` tip so the npm provenance commit, the `v0.3.1` tag and
  the public market metadata line up. Adds the documented plugin-market index
  entries and refreshed README to the published package. No runtime behaviour
  changed from 0.3.0.

## 0.3.0 — 2026-10-29

### Added

- **Inspiration intake from links.** The new **Add from link** dialog captures
  public page URLs (Open Graph/Twitter preview image, title, author, site,
  description, canonical URL) and direct image URLs, with source links kept on
  every reference. New Host endpoints: `GET /moodboard/api/sources` and
  `POST /moodboard/api/import` (`urls`, `paths`, or `source` + `query`).
- **Mobbin and Are.na discovery.** Mobbin screens can be searched and imported
  through the official REST API (`MOBBIN_API_KEY`, Team/Enterprise; image URLs
  are downloaded immediately because they expire). Are.na public search works
  without a key. Provider names, platforms, app names and source URLs become
  tags/notes.
- **Browser-MCP bridge.** The `moodboard` tool's new `import` action accepts
  absolute local screenshot paths, so a Chrome DevTools MCP or Playwright MCP
  capture of a logged-in/bot-protected site (Dribbble, Mobbin web UI) can be
  added without manual upload.
- **Reference-to-component workflow.** New `moodboard` tool actions `sources`
  and `workflow`, a `moodboard:inspiration-workflow` system-prompt section, a
  copyable workflow in the panel, and `docs/INSPIRATION-WORKFLOW.md` covering
  collect → curate → extract → translate → build → verify → record, plus the
  source matrix and browser-MCP setup.
- **SSRF-safe source fetching in a dependency-free module.** `sources.js`
  validates http(s) URLs, blocks loopback/private hosts and redirect escapes,
  caps page/image sizes, applies timeouts, and never logs secrets or bytes.

### Changed

- `sources.js` joins the published bundle (`package.json` `files`).
- The panel header and empty state offer **Add from link**; the import dialog
  supports Link and Discover modes with per-item results and silent board
  refresh.
- The import dialog now uses the panel's selected-chip treatment for its mode
  switch, standard 32px action buttons, and a compact Results field so it
  matches the rest of the panel at both widths and themes.
- README and the build contract document the new routes, actions and data file;
  the panel screenshot is refreshed and the dialog has its own screenshot.

### Fixed

- Are.na text blocks no longer consume the requested image-block limit; the
  adapter now takes the first `limit` blocks that actually carry an image.
- `discoverReferences` accepts only `mobbin` and `arena`; a `web` (or any other
  catalog id) is rejected with `invalid-argument` before any request is made,
  instead of silently falling through to an Are.na search.

## 0.2.11 — 2026-10-28

### Changed

- Replaced the timed, one-time "star the suite" overlay prompt with a quiet,
  user-initiated star link in the Moodboard panel header. It never interrupts
  or auto-opens; it links to the Stijnus DSH plugin suite on GitHub.

## 0.2.10 — 2026-10-28

### Added

- A one-time, dismissible "star the suite" prompt in the app overlay links to
  the five Stijnus plugin repositories. It shows at most once per browser and
  the whole suite shares the marker, so installing all five cannot stack five
  prompts.

## 0.2.9 — 2026-10-27

### Fixed

- The panel now picks up board writes made outside its own session — most
  importantly references the agent adds through `POST /moodboard/api/images` —
  instead of showing a stale board until the page or desktop app is reloaded.
  The client polls a cheap revision endpoint every few seconds while the
  document is visible and checks immediately on window focus, network recovery
  and visibility return; a changed revision (or board timestamp, so a Host
  reload is noticed too) re-reads `/api/state`, and that refresh stays silent
  (no loading skeleton, no error banner while a board is loaded). Uploads and
  mutations in flight are never interrupted by a poll, a hung revision read is
  aborted after 5 s, and the poll defers to any full refresh already running.
- A poll that recovers a failed activation read clears the stale "could not
  load" banner instead of leaving the loaded board under it.
- Added `GET /moodboard/api/revision` (`{ ok, revision, updatedAt, images }`)
  for change detection; `GET /moodboard/api/state` now carries the same
  process-local monotonic `revision` alongside `board`. Reads never bump it, and
  every committed write does.

### Added

- Regression tests for the revision endpoint (external upload, patch and delete
  bump it; reads do not; the activation load sets a positive revision) and for
  the client sync loop (unchanged revisions and timestamps do not re-read, the
  poll path never shows the loading state, hidden documents do not poll,
  foreground events check at once, transient revision- and state-read failures
  stay invisible once a board is loaded, the revision read is aborted at its
  deadline and the next poll still works, a poll never supersedes an in-flight
  refresh, auto-recovery clears the load error, and disposal stops the
  timer/listeners), plus an end-to-end test driving a real loopback HTTP Host
  while the client polls — the exact reported flow.

## 0.2.8 — 2026-10-25

### Changed

- Advertise a catalog category so plugin markets place it under UI instead of guessing.

## 0.2.7 — 2026-10-25

### Changed

- Renamed the npm package from `@stijnus/dsh-moodboard` to `dsh-moodboard`, in
  line with the other DSH plugins. The bundle row, client plugin id and install
  instructions changed with it. `@stijnus/dsh-moodboard` no longer resolves on
  npm (it was unpublished, so old pins return 404 — install `dsh-moodboard`).
  No behaviour changed.

## 0.2.6 — 2026-10-25

### Fixed

- Image URLs now carry the attachment revision (`?v=<attachmentId>`). A request
  for a revision that is no longer on the board answers 404 instead of serving
  different bytes, and only versioned responses are cached `immutable`;
  unversioned requests answer `no-store`.
- The gallery revokes an object URL when a board refresh replaces or removes the
  image, and discards an in-flight load that resolves after the image left the
  board, so a stale thumbnail can no longer repopulate the cache.
- Switching references no longer shows the previous image while the new one
  decodes.
- The metadata editor compares against the last loaded revision, so a server
  update is adopted while genuinely unsaved edits keep Save offered.
- Re-mounting the plugin after disposal no longer leaves the client disposed.

### Changed

- `get` returns complete notes, tags and source URL. `active` and `query`
  overviews now include reference IDs and point at `get`/`list` for full
  metadata; `list` lines carry the id.

### Added

- Behavior tests for revision-scoped image URLs, complete `get` metadata, client
  cache release, in-flight cancellation and the editor dirty baseline, plus two
  reference fixtures and `docs/LIVE-TEST.md` recording the manual verification.

## 0.2.5 — 2026-10-25

- Block reads and writes after an initial board load failure instead of replacing existing data with an empty board.
- Require a successful recovery backup before replacing corrupt board data.
- Add behavior tests for persisted image metadata, pins, model image blocks and failed-load protection.

All notable changes to this project are documented in this file.

## [Unreleased]

## [0.2.4] - 2026-10-25

### Removed

- Board palette strip: display-only dominant-color extraction had no agent or
  API integration and duplicated what the references already convey. Palette
  data is planned to return with the 0.3 token-export work.

### Changed

- Modernized the Moodboard panel with harness-native styling: surfaces,
  borders, text, buttons, inputs and links now come from DSH theme tokens
  (light and dark), and the only custom colour is a low-saturation warm tint
  used sparingly on the active style-guide surface and pinned affordances.
  The panel gains a hero-style active style guide, sticky search/tag toolbar,
  uniform gallery cards with hover actions and an explicit selection check,
  and a sticky inspector footer.
- Removed the permanent drop zone: upload is available from the header and
  empty state, and a full-panel drag overlay appears only while dragging.
- Multi-select now uses a floating bottom command bar and appears only for two
  or more images; single-image actions live in the inspector.
- Upload confirmations became auto-dismissing status pills.
- The inspector turns into a dismissible bottom sheet on narrow screens, and
  card actions collapse to icon-only controls on touch.
- Improved light-theme contrast for success/warning text, form boundaries and
  the source link; added reduced-motion fallbacks for all new transitions.

### Added

- Lightbox position counter, inline pin toggle and an "Edit details" action.
- Clickable active style-guide thumbnails that open the reference lightbox.
- Skeleton gallery while the board loads and a richer empty state with one
  primary "Add images" action plus clipboard paste.
- `Merge tags` naming for the tag manager (it merges into a new tag name).

## [0.2.3] - 2026-10-25

### Added

- Select all visible images (⌘/Ctrl+A) and invert the selection
  (⌘/Ctrl+Shift+A or the bulk bar's Invert action), with toolbar buttons and
  live status announcements; shortcuts stay inert in text fields, dialogs and
  the lightbox.
- Gallery images load lazily near the viewport and the grid renders in pages
  (`GALLERY_PAGE_SIZE`, auto-loading near the bottom), so large boards no
  longer fetch every thumbnail up front.
- Keyboard ordering: `Alt+←/→` on a focused card moves it (focus follows the
  card after the refresh), `/` focuses the gallery search, and `?` opens a
  localized shortcuts dialog.
- Drag edge cases: a drag-time drop zone moves a card to the end, Escape
  cancels an in-flight drag, and Move left/right buttons in the details panel
  give a touch/accessible alternative to drag-and-drop.

## [0.2.2] - 2026-10-25

### Added

- Tag autocomplete in the metadata and bulk tag inputs.
- Tag manager: rename or merge a tag across the whole board via
  `POST /moodboard/api/tags/merge`, with per-tag counts.
- Copy/paste tags, notes and source URL between references.
- Board palette strip extracted client-side from the references; click a
  swatch to copy its hex.

## [0.2.1] - 2026-10-25

### Added

- Gallery search across name, tags, notes and source URL, combinable with the
  tag filter; drag reordering pauses while a filter or search is active.
- Reference lightbox: full-size view with previous/next navigation, arrow keys,
  focus trapping and focus restore, tags, notes and source link.

## [0.2.0] - 2026-10-25

### Added

- Clipboard paste of images (⌘V/Ctrl+V) and a toolbar Paste button.
- Drag-to-reorder gallery cards with a persisted manual order.
- Multi-select (Shift/Cmd/Ctrl-click) with a bulk toolbar: pin, unpin, add tag,
  remove.
- Host endpoints `POST /moodboard/api/images/reorder` and
  `POST /moodboard/api/images/bulk`.

### Changed

- Gallery order is now the manual board order instead of pinned-first; pinned
  references remain in the active style-guide strip and keep their badge.

## [0.1.2] - 2026-10-25

### Changed

- README: npm/CI/provenance badges and a trusted-publishing and provenance
  section. Metadata-only release; no runtime or API changes.

## [0.1.1] - 2026-10-25

### Changed

- First release published through npm trusted publishing (GitHub Actions OIDC)
  with a provenance attestation. No runtime behaviour changes from 0.1.0.

## [0.1.0] - 2026-10-25

### Added

- Moodboard panel in the DeepSeek Harness Web UI: sidebar entry, gallery of
  thumbnails, drag-and-drop upload, tag filter, active style-guide strip.
- Per-image metadata editor: name, tags, notes, source URL, pin switch,
  replace and inline-confirmed remove.
- Durable board persistence in `<DSH_HOME>/moodboard/board.json` with atomic
  writes and corrupt-file recovery; images in the harness attachment store.
- Agent tool `moodboard` with `active`, `query`, `list`, `get`, `brief`; active
  and query responses carry real image content blocks plus tags, notes and
  sources.
- System-prompt style-guide section and a composer control that inserts the
  moodboard directive into the draft without sending.
- Owner-authenticated HTTP API for state, upload, patch, replace, delete,
  active guide, tag query, health and raw image bytes.
- English and Chinese UI copy; theme-token styling; smoke test suite and
  tag-driven npm release workflow.
