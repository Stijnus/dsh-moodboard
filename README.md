# dsh-moodboard

[English](./README.md) · [中文](./README-zh-CN.md)

[![npm](https://img.shields.io/npm/v/dsh-moodboard)](https://www.npmjs.com/package/dsh-moodboard)
[![provenance: signed](https://img.shields.io/badge/provenance-signed-brightgreen)](https://www.npmjs.com/package/dsh-moodboard)
[![test](https://github.com/Stijnus/dsh-moodboard/actions/workflows/test.yml/badge.svg)](https://github.com/Stijnus/dsh-moodboard/actions/workflows/test.yml)
[![release](https://github.com/Stijnus/dsh-moodboard/actions/workflows/release.yml/badge.svg)](https://github.com/Stijnus/dsh-moodboard/actions/workflows/release.yml)
[![license](https://img.shields.io/npm/l/dsh-moodboard)](LICENSE)
[![topic](https://img.shields.io/badge/topic-dsh--plugin-blue)](https://github.com/topics/dsh-plugin)

A **visual reference moodboard** for the DeepSeek Harness Web UI. Collect
screenshots and inspiration images, tag and annotate them, pin the ones that
define your app's visual language, and the agent reads that style guide — the
images themselves, not a description — before it generates or restyles UI. The
board is local, and the panel follows the Harness design tokens in light and
dark instead of carrying a palette of its own.

**Current release: [latest on npm](https://www.npmjs.com/package/dsh-moodboard)** · [Install](#install) · [Usage](#usage) · [中文说明](#中文说明)

- **Active style guide** — pin the images that define the look; the agent reads
  those images themselves, not a description, before it designs UI.
- **Gallery and inspector** — search name, tags, notes and source, filter by
  tag, drag to reorder, and open the `16:10` inspector to edit details, copy
  metadata, or pin the reference.
- **Capture and discovery** — drop files, paste with ⌘V/Ctrl+V, capture link
  previews, or search Mobbin and Are.na; up to 20 links per import, with
  duplicate detection before any fetch.
- **Organize and reuse** — bulk selection, tag rename/merge, metadata copy/paste
  between references, and a lightbox for comparing them side by side.
- **Agent integration** — the `moodboard` tool, two prompt sections, and a
  **Moodboard** composer button that inserts a reference directive into the
  draft without sending it.
- **My Plugins settings and version check** — manage the Mobbin key from the
  plugin page's **Settings** tab and check the latest npm release from the
  right-hand **Latest release** card.

## Demo

![Moodboard panel, inspector, and import dialog](https://raw.githubusercontent.com/Stijnus/dsh-moodboard/main/docs/demo.gif?v=0.4.5)

<sub>Captured UI states, animated · pin, inspect, and import references.</sub>

[Install](#install) · [Usage](#usage) · [How it works](#how-it-works) · [Changelog](CHANGELOG.md)

## Quick start

```sh
dsh plugin --profile web add dsh-moodboard
```

Enable the **Moodboard** bundle on the Plugins page, then restart the Harness
(or refresh the Web UI) if the sidebar entry does not appear.

<sub>More from this suite: [Composer Predictions](https://github.com/Stijnus/dsh-composer-predictions) · [Workspace Status](https://github.com/Stijnus/dsh-workspace-status) · [Workspace Studio](https://github.com/Stijnus/dsh-workspace-studio) · [Prompt Rewrite](https://github.com/Stijnus/dsh-prompt-rewrite) · [Snippets](https://github.com/Stijnus/dsh-composer-snippets) · [Skills Studio](https://github.com/Stijnus/dsh-skills-studio) · [Rev Eng](https://github.com/Stijnus/dsh-rev-eng)</sub>

<sub>⭐ If this saves you a step, a star helps the next DSH user find it.</sub>

## Install

Requires Harness `>=0.4.0-rc.1 <0.5.0-0` and the Web profile. The Host half
needs the `attachments`, `tools`, `systemPrompt`, `webServer` and `connection`
services (`connection` is only used for the DSH 0.2.x admission fallback; DSH
0.3.x WebServer admits the route and passes the owner Peer); the browser half
needs the sidebar, layout and locale slots.

In the **DeepSeek Harness desktop app or Web GUI**: **Plugins → Install**, then
enter `dsh-moodboard`. That installs the package and enables the bundle in one
step; the agent's `plugin_manager` tool does the same with
`action: "install_bundle"` and `target: "dsh-moodboard"`. The CLI command only
installs the package; enable the **Moodboard** bundle afterwards on the Plugins
page:

```bash
dsh plugin --profile <profile> add dsh-moodboard
```

Discover also accepts a market index: the
[suite index](https://raw.githubusercontent.com/Stijnus/dsh-composer-predictions/main/market-index.json)
lists the sibling plugins, and the
[Moodboard index](https://raw.githubusercontent.com/Stijnus/dsh-moodboard/main/market-index.json)
lists this one.

> **Renamed in 0.2.7.** This plugin publishes as `dsh-moodboard`. The earlier
> scoped name `@stijnus/dsh-moodboard` was unpublished, so pins to it now return
> 404 — install `dsh-moodboard` and remove the old entry from your profile.

## Usage

1. Open **Moodboard** from the sidebar: image and pinned counts, **Add images**,
   **Add from link**, **Paste image**, **Copy agent brief** and shortcuts.
2. Add references by dragging files onto the page, pasting with ⌘V/Ctrl+V,
   picking files with **Add images**, or opening **Add from link** to paste URLs
   or search Mobbin/Are.na.
3. Select a card for the inspector: edit name, tags, notes and source URL, copy
   metadata onto another reference, or pin it with **Style guide**; **Manage**
   moves, replaces or removes it.
4. Search and tag filters combine; open a reference in the lightbox, or
   Cmd/Shift-click several cards for the bulk bar. Press `?` for shortcuts.
5. Insert the reference directive with the composer's **Moodboard** button, or
   copy a ready-made brief from the header. It goes into the draft and is never
   sent for you.

![Moodboard panel: active style guide, gallery, tag filters and reference cards](https://raw.githubusercontent.com/Stijnus/dsh-moodboard/main/docs/panel.jpg?v=0.4.5)

### Pull inspiration automatically

**Add from link** opens the **Add references** dialog, which has two intakes:

- **From links** — paste up to 20 public page URLs. The Host stores each page's
  Open Graph/Twitter preview with its title, author, site, description and
  canonical URL; direct image URLs work too. Links already on the board are
  skipped, and the same bytes under another URL count as a duplicate.
- **Discover** — search **Mobbin** screens (official REST API, Team/Enterprise
  key) or **Are.na** (public, no key). Mobbin image URLs expire, so the bytes
  are downloaded immediately; app names and source links become tags/notes.
  Only `mobbin` and `arena` are accepted.

![Add references dialog: From links and Discover tabs, live link counter, tags and pin setting](https://raw.githubusercontent.com/Stijnus/dsh-moodboard/main/docs/import-dialog.jpg?v=0.4.5)

The dialog has a brand link badge, segmented tabs, a live `n / 20 links`
counter, a pin setting row and a sticky footer. After an import it reports
added / already-on-board / failed counts and a **Copy workflow** action, and
stays open while the board refreshes behind it.

The agent has the same abilities: `action: "import"` with `urls`, `paths`
(local screenshots from a browser MCP) or `source` + `query`, `sources` to list
what is configured, and `workflow` for the reference-to-component method.
Dribbble blocks server-side page fetches, so capture it with a browser MCP or
upload the screenshot — see
[docs/INSPIRATION-WORKFLOW.md](https://github.com/Stijnus/dsh-moodboard/blob/main/docs/INSPIRATION-WORKFLOW.md).

### Inspect and refine references

![Reference inspector: Style guide pill, 16:10 preview, Details and Metadata sections, sticky Save footer](https://raw.githubusercontent.com/Stijnus/dsh-moodboard/main/docs/inspector.jpg?v=0.4.5)

Selecting a gallery card opens the inspector next to it:

- **Details** — name, tags with autocomplete, notes, source URL with **Open
  source link**, and the “Only http and https links are kept” hint.
- **Metadata** — **Copy tags & notes** captures tags, notes and source URL;
  **Paste copied metadata** applies them elsewhere and marks the form dirty.
- **Style guide** — the **Use as a style-guide reference** switch, mirrored by
  the header's **Style guide** pill.
- **Manage and footer** — a grouped move pair, **Replace**, a borderless
  **Remove** with inline confirm, and a sticky saved/unsaved footer. A disabled
  Save reads as inactive.

The inspector is a 360px side column on wide screens, narrows to 330px below
1100px, and becomes a dismissible bottom sheet at 1024px and below.

### From inspiration to components

1. **Collect** 5–10 references for the same job, with source links.
2. **Curate** with role tags (`layout`, `type`, `palette`, `component`,
   `motion`, `flow`) and pin the 2–4 that define the direction.
3. **Extract** borrow/avoid notes: structure, spacing rhythm, type scale, color
   roles, radius/elevation, icon style, motion — and what not to copy.
4. **Translate** into your own tokens and content for the page archetype.
5. **Build** one representative component per role, with states, dark mode,
   keyboard/focus, responsive behavior and reduced motion.
6. **Verify** at the same viewport, then **record** it as the style guide.

Full guide:
[docs/INSPIRATION-WORKFLOW.md](https://github.com/Stijnus/dsh-moodboard/blob/main/docs/INSPIRATION-WORKFLOW.md).

## 中文说明

给智能体一份**视觉参考**：把截图和灵感图收进情绪板，打标签、写备注，固定出风格指南——
智能体在生成或改版界面之前会先读这份指南。界面完全由 Harness 设计令牌构成，
浅色与深色下都与宿主界面一致。收录方式包括拖拽或 ⌘V 粘贴、**Add from link**
贴网页地址、**Discover** 搜 Mobbin / Are.na，以及用 `moodboard` 工具的
`action: "import"` 从浏览器 MCP 截图导入。

安装：`dsh plugin --profile web add dsh-moodboard`，然后在 Plugins 页面启用
**Moodboard** bundle，重启 Harness（或刷新 Web 界面）。Mobbin 搜索需要
Team/Enterprise 密钥（`MOBBIN_API_KEY`），Are.na 无需密钥。完整说明见
[README-zh-CN.md](./README-zh-CN.md)。

## How it works

- **Host half** (`index.js`) registers the `/moodboard` prefix route, the
  `moodboard` tool and two prompt sections. Board state lives behind a write
  lock; image bytes are committed first, so a slow save or a 20-image import
  does not queue other edits behind it. Every request passes
  `ctx.connection.admit()` and must carry the owner principal.
- **Client half** (`client.js`) registers the sidebar page and composer control
  and syncs through a cheap revision read; a changed `revision` or board
  timestamp re-reads the board once, silently. Thumbnails load from versioned
  image URLs with native lazy loading, falling back to an authenticated blob
  read.
- **Intake** (`sources.js`, no runtime dependencies) blocks private and loopback
  hosts and redirect escapes, caps sizes and applies timeouts. Its `node:http`/
  `node:https` client rejects private and reserved addresses at socket lookup,
  so the validated address is the connected one.
- **Agent** — `active` and `query` return the reference images as image content
  blocks (max 6 per call), so the model analyzes the pixels. The plugin never
  edits your code or styles on its own.

## Agent API

### Tool `moodboard`

| action | meaning |
|---|---|
| `active` (default) | pinned style guide, or the whole board when nothing is pinned. Returns metadata **and** the images themselves. |
| `query` | filter by tag(s): `tags: ["dark","typography"]`, `match: "any" \| "all"`. Returns matching images. |
| `list` | metadata for every image, no image bytes (cheap overview). |
| `get` | one image by `id`, with complete notes, tags and source URL. |
| `brief` | text-only style brief (names, tags, notes, sources). |
| `import` | add references: `urls` (link capture), `paths` (local screenshots), or `source` + `query` (Mobbin/Are.na discovery). Optional `tags`, `notes`, `pinned`; `platform` (`ios`/`web`) and `limit` (1–12) for discovery. |
| `sources` | list the configured inspiration sources, the local config path and the browser-MCP bridge hint. |
| `workflow` | the reference-to-component method plus the active brief. |

`includeImages: false` suppresses image content blocks. `active` and `query`
return abbreviated overviews with reference IDs; use `get` for complete
metadata, or `list` to find all reference IDs. `import` returns imported images,
`duplicates` (already on the board by source URL or identical bytes) and
per-item `failures`; a failed item never fails the whole batch. Links and
discovery images are fetched four at a time.

### HTTP endpoints

The Host half serves one authenticated prefix route `/moodboard` (owner session
cookie required, same origin as the Web UI). The tool is the normal path; these
endpoints exist for the panel and for programmatic reads:

| Method + path | Purpose |
|---|---|
| `GET /moodboard/api/state` | full board + revision |
| `POST /moodboard/api/images` | upload `{ data, mediaType, name?, tags?, notes?, sourceUrl? }` |
| `PATCH /moodboard/api/images/<id>` | update `name`, `tags`, `notes`, `sourceUrl`, `pinned`, `order` |
| `POST /moodboard/api/images/<id>/replace` | replace bytes, keep metadata |
| `DELETE /moodboard/api/images/<id>` | remove |
| `POST /moodboard/api/images/reorder` | set the complete gallery order `{ ids: [...] }` |
| `POST /moodboard/api/images/bulk` | bulk `{ ids, pinned?, addTags?, removeTags?, delete? }` |
| `POST /moodboard/api/tags/merge` | rename/merge `{ from, to }` across the board |
| `GET /moodboard/api/active` | active guide with tags/notes/sources/brief |
| `GET /moodboard/api/query?tag=…&match=any&limit=50` | tag lookup (limit 1–200, default 50) |
| `GET /moodboard/api/health` | liveness + image count |
| `GET /moodboard/api/revision` | cheap change detector `{ revision, updatedAt, images }` |
| `GET /moodboard/api/sources` | configured sources, workflow text, config path |
| `GET /moodboard/api/settings` | Mobbin key status (never the key itself), config path, env variable |
| `POST /moodboard/api/settings` | `{ mobbinApiKey }` — save the key in `sources.json`; blank or empty clears it |
| `GET /moodboard/api/version` | latest npm release beside the running version (`?refresh=1` bypasses the 5-minute cache) |
| `POST /moodboard/api/import` | `{ urls }` / `{ paths }` / `{ source, query, platform?, limit? }` + `tags?`, `notes?`, `pinned?`; returns `{ imported, duplicates, failures }` |
| `GET /moodboard/image/<id>?v=<attachmentId>` | normalized image bytes for that revision |

All JSON responses use `{ ok: true, … }` or
`{ ok: false, error: { code, message } }`. `GET /moodboard/api/state` carries
the same process-local `revision` as `/api/revision`; the panel compares it (and
the board timestamp, so a Host reload is noticed) and only re-reads on change.

## Configuration

The bundle row (`id: moodboard`, `name: dsh-moodboard`) takes no options, so
this is the whole surface:

- **Mobbin key** — `MOBBIN_API_KEY` in the environment or
  `{ "mobbinApiKey": "…" }` in `<DSH_HOME>/moodboard/sources.json` (the
  snake_case `mobbin_api_key` alias is accepted). The file is re-read on every
  import and the environment variable wins. A missing key only disables Mobbin
  discovery; Are.na and link import keep working. **My Plugins → Moodboard →
  Settings** writes the same file through `POST /moodboard/api/settings`,
  never echoes the saved key, and notes when `MOBBIN_API_KEY` takes precedence.
- **Home directory** — `DSH_HOME` overrides the default `~/.dsh` for the board,
  the attachment store and `sources.json`. Sizes, caps and timeouts are fixed.

## Plugin page: settings and version check

**My Plugins → Moodboard → Settings** shows the source configuration in one
place: a password field for the Mobbin API key, the current status (not
configured, connected from the file, or connected via `MOBBIN_API_KEY`) and the
config file path. Saving an empty field removes the saved file key; saving a
key writes `<DSH_HOME>/moodboard/sources.json` atomically with mode 0600 and
preserves unrelated keys. The request response never includes the key.

The plugin page's right-hand **Version information** rail gets a **Latest
release** card below the native Current version / Code source / Package name
facts. It shows the latest npm version, a status (up to date, update available,
ahead of npm, not published on npm, unreachable, or unable to compare), and the
last-checked time, with a **Check again** button that calls
`/moodboard/api/version?refresh=1`. The Host reads the latest tag from
`registry.npmjs.org` then `registry.npmmirror.com`, caches a successful answer
for five minutes and keeps failures retryable. A linked local copy is never
replaced by the card: update its git checkout to pick up a new release, or use
the release link when an update exists. There is no second version card in the
main column.

## Data

- Metadata: `<DSH_HOME>/moodboard/board.json` — atomic writes, and a corrupt
  file is backed up as `board.corrupt-<timestamp>.json` before starting empty.
- Images: content-addressed in the harness attachment store, kept as-is when
  they already fit (max edge 1600 px, at most 8 MiB), otherwise downscaled in
  the UI. They are never deleted automatically; removing a board entry only
  removes the reference.
- If the saved board cannot be read or its recovery backup cannot be written,
  the plugin reports a storage error and blocks changes until you fix the
  storage and reload; existing board data is retained.

## Visual language

Plugin chrome composes the Harness design tokens (`--dsw-alias-*`,
`--dsw-radius-*`, `--dsw-font-family`, `--ds-ease-in-out`) through a small local
layer (`--mb-*`): the canvas, cards and popovers use the harness elevation ramp,
borders the border scale, corners the 4/8/12/16/20 radii, and the accent is the
harness brand — monochrome by design, near-black in light and near-white in
dark, with `--dsw-alias-label-primary-inverted` text on top. No host token is
overridden, so both themes follow the host without a theme hook. Motion is quiet
(180ms; `prefers-reduced-motion` turns transitions and lift off). The design
brief and token table are in
[docs/UI-REDESIGN.md](https://github.com/Stijnus/dsh-moodboard/blob/main/docs/UI-REDESIGN.md).

## Privacy and limits

- The board and the image bytes stay in `<DSH_HOME>` on this machine: no
  telemetry, no cloud sync, no account of the plugin's own.
- Adding a reference by link fetches that page from the Harness host. Only
  http(s) URLs are fetched, private and loopback hosts are blocked, redirects
  are followed manually, and page and image sizes are capped.
- Discovery calls the Mobbin REST API with your key, or Are.na's public API;
  the key is read from the environment or `sources.json` and never logged.
- When the agent reads the board, the images (or with `brief`, only names,
  tags, notes and sources) go to the configured model route like any other
  attachment. Pin only what you are willing to share with that model.
- Every HTTP route requires the owner session cookie and the same-origin fence;
  a bash/curl caller has no cookie, so use the `moodboard` tool instead.
- Dribbble blocks server-side page fetches; capture it with a browser MCP or
  upload the screenshot.

## Limits

- Up to 200 images, 20 tags per image (48 chars each), 4000-char notes,
  200-char names and 2000-char source URLs.
- Uploads that already fit (max edge 1600 px, at most 8 MiB) are sent as-is,
  which keeps screenshot text crisp and GIFs animated; larger files are
  downscaled client-side to a 1600 px edge (PNG lossless, others WebP/JPEG at
  quality 0.85). A source file is capped at 25 MiB and the API image payload at
  32 MiB of base64.
- Imports: up to 20 links or paths per call and 12 discoveries per call
  (default 6); remote pages are capped at 4 MiB and remote images at 12 MiB.
  Only http(s) URLs are accepted, and only image blocks count toward an Are.na
  result limit (text blocks are skipped).
- The `moodboard` tool returns at most 6 image content blocks per call, and the
  brief is capped at 20 lines.

## Releases and provenance

Releases are tag-driven and published from GitHub Actions using npm **trusted
publishing** (OIDC). No long-lived npm token is stored in the repository: npm
trusts this repository's `release.yml` workflow at a tagged commit, and the
short-lived credential minted for that run cannot be reused elsewhere.

Every release from `0.2.8` onward carries a provenance attestation that binds
the tarball to this repository, the workflow file, and the commit. `0.2.7` (the
first release under the current name) has no attestation, and the earlier
`@stijnus/dsh-moodboard` versions are unpublished. Verify a release with
`npm view dsh-moodboard@<version> dist.attestations` and `dist.integrity`; the
attestation URL resolves to the signed in-toto statement. Setup, tag/release
steps and post-publish checks are in
[RELEASING.md](https://github.com/Stijnus/dsh-moodboard/blob/main/RELEASING.md).

`npm test` runs the syntax checks and the full `node:test` suite;
`npm run pack:check` verifies the published tarball file list. A real-render
harness (`node verification/harness/capture.mjs`) runs the actual `client.js`
under a stubbed host and captures each UI state in light and dark. CI runs
Node 24 and the plugin has no runtime dependencies; the build contract is
[docs/CONTRACT.md](https://github.com/Stijnus/dsh-moodboard/blob/main/docs/CONTRACT.md).

## Uninstall

Remove the bundle and restart the Harness:

```sh
dsh plugin --profile <profile> remove dsh-moodboard
```

The board stays in `<DSH_HOME>/moodboard/board.json`, and the image bytes stay
in the attachment store; remove them yourself if you want a clean slate.

## Changelog

See [CHANGELOG.md](https://github.com/Stijnus/dsh-moodboard/blob/main/CHANGELOG.md).

## Contributing

Issues and pull requests are welcome. For bug reports, include your Harness
version, plugin version, and steps to reproduce; omit API keys and private
screenshots you would not want to publish.

## More DSH plugins by Stijnus

Install any of these the same way: `dsh plugin add <name>`.

| Plugin | What it does |
| --- | --- |
| [`dsh-composer-predictions`](https://github.com/Stijnus/dsh-composer-predictions) | Tab autocomplete in the composer: next-message ghost text, inline draft continuation, candidate cycling. |
| [`dsh-composer-snippets`](https://github.com/Stijnus/dsh-composer-snippets) | Reusable prompt, command and example snippets, inserted from the `/` menu or a trigger word. |
| [`dsh-prompt-rewrite`](https://github.com/Stijnus/dsh-prompt-rewrite) | Rewrites the composer draft into a structured prompt, with a preview before it replaces anything. |
| [`dsh-workspace-studio`](https://github.com/Stijnus/dsh-workspace-studio) | Collapsible sidebar sections, a background AI organizer, and conversation moves between workspaces. |
| [`dsh-workspace-status`](https://github.com/Stijnus/dsh-workspace-status) | Status marks on workspace rows, a pinned-conversation section, and pinned-only notifications. |
| [`dsh-skills-studio`](https://github.com/Stijnus/dsh-skills-studio) | A Skills page in Settings: inspect what the registry serves, install, edit and validate `SKILL.md` files. |
| [`dsh-rev-eng`](https://github.com/Stijnus/dsh-rev-eng) | The REA and BAMA agent skill packs for reverse engineering apps and building native Mac apps. |
| [`dsh-moodboard`](https://github.com/Stijnus/dsh-moodboard) | Visual reference boards and pinned style guides the agent reads before it generates or restyles UI. |
| [`dsh-ds-kanban`](https://github.com/Stijnus/dsh-ds-kanban) | A live Kanban board over the sessions, goals and subagents Harness already tracks. |
| [`dsh-local-router`](https://github.com/Stijnus/dsh-local-router) | Local-first provider routing: cloud by default, a local model only when a rule matches. |

## License

MIT. Icon and screenshots: original artwork for this plugin; the screenshots
use the project's own reference board.
