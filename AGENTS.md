# Lemon Boards — Agent Guidelines & Project Rules

Lemon Boards is a standalone app of the **LemonStack**: a bounded pastel canvas with
pinned notes (characters, ПК-1/ПК-2/ПК-3 workstations, media player, todo progress,
privacy and an AI-agent access flag). It reuses the ecosystem patterns of
**Timelines** (privacy/agents/members), **Lemon Seasons neurons** (feed binding) and
**Lemon Media Hub** (uploads & playback).

## Source of truth
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — adapted architecture, data model and API contract.
- [`docs/ADAPTATION.md`](./docs/ADAPTATION.md) — what changed vs. the original start documents and why.
- The `*.md` files in the repo root are the **original** start documents; they are kept for history.

## Component Architecture (Angular 18)
All Angular components must follow [`.agents/rules/component-architecture.md`](./.agents/rules/component-architecture.md):
- **External templates (`templateUrl`)** — inline `template` is prohibited for markup > 15 lines.
- **Size limits** — `.component.ts` 50–200 lines (soft 250, hard 350); `.component.html` 30–150 lines (soft 200, hard 300).
- **SOLID** — components render and delegate; HTTP, computation, drag math and playback state live in services/helpers.
- **OnPush + signals** — `ChangeDetectionStrategy.OnPush`, `input()`, `output()`, `@if`, `@for ... track`.
- **Dumb vs smart** — routed pages orchestrate; canvas/cards/player are presentational.

## Modal Rule
All dialogs follow [`.agents/rules/modal-interaction.md`](./.agents/rules/modal-interaction.md):
Escape closes, backdrop closes only when both `mousedown` and `click` start on the backdrop,
explicit close/cancel, clean state reset, `role="dialog"`, `aria-modal="true"`.
Use `ModalOverlayDirective` (`appModalOverlay`).

## Character Select Rule
All character (`BoardActor`) selectors follow [`.agents/rules/actor-select.md`](./.agents/rules/actor-select.md):
never use a native `<select>` to pick a character — always use `CloudThemedSelectComponent`
(`<lemon-themed-select>`) from `@lemon/universe-ui` with hero avatars and search enabled.

## Board Invariants (must not regress)
1. **Bounded geometry** — a board is a fixed `width × height` container, never an infinite canvas.
   Every note `(x, y)` is clamped server-side to the board bounds (`clampNotePosition` from `@lemon/boards-sdk`).
2. **Coordinate space** — DB stores canonical anchor coordinates in board units (`1 board unit = 1 CSS px`
   at `1.0x` scale) with `transform: translate(-50%, -100%)`. Freeform canvas views (`Desktop` and
   `Simple Board`) support viewport zoom (`0.4x–1.15x`), dividing pointer/drag deltas by `zoom`
   so persisted coordinates always stay in canonical board units.
3. **Privacy contour** — `PRIVATE` boards are visible only to the owner/added members.
   Global admin/API tokens do **not** bypass private membership (Timelines invariant).
4. **AI-agent flag** — `allowAgents = false` blocks MCP, agent profiles, API tokens and admin
   bypass for that board (see `isAgentAccessBlocked`). UI must show the lock badge.
5. **Characters & workstations** — notes snapshot `actorId/actorName/actorAvatar/actorAccent`
   from the canonical Lemon Heroes roster and record `workstationUser` (`ПК-1|ПК-2|ПК-3`).
6. **Media** — binaries go through Lemon Media Hub (`/api/media/upload` proxy); never store
   base64 blobs in PostgreSQL. Local fallback is allowed only when the hub is offline.
7. **Seasons binding is best-effort** — a Seasons/Media outage never fails note creation;
   sync status is reported, not thrown.
8. **Pinned notes** — pinning is a first-class flag (`is_pinned`, `pinned_at`), independent of
   the decorative pin stem (`has_pin`).
9. **Bounded zoomable map (`Desktop` & `Simple Board`)** — a board defaults to `1:1` (one board
   unit = one CSS pixel) and supports cursor-anchored scroll zoom plus overview/fit controls
   (`0.4x–1.15x`) alongside panning so dense clusters stay navigable. Scenery/gradient/pattern
   live in `.board-backdrop` and adapt to mobile/medium screens. Floating topbar, search, tool
   panels, compact bottom action capsule, and chat are islands over the canvas, not layout blocks.
10. **Macros & tool panels** — the six-card vertical menu on the right (music, photo, video,
   calendar, todolist, idea) is pinned to the top and grows downwards. It is a shortcut, not
   a separate entity: it opens the normal composer prefilled with the matching
   `AUDIO/PHOTO/VIDEO/CALENDAR/TODO/IDEA` style, title, tag and (for calendar) `eventAt`.
   Resulting notes obey the same privacy, validation and clamping rules. Pinned messages
   live in the far-left rail; the pinned tray keeps its own height while the history below
   takes the rest of the rail and scrolls separately, so a message's length never resizes
   the neighbouring island. `Panel1 · Ресурсы` and `Panel2 · Фильтры` are header toggles
   that expand a section under the header (integrations or filters) in `layout="section"`.
   The header itself stays dismissible: `Только холст` hides it together with every panel,
   while the compact layout collapses it to a single row.
11. **Chat + integrations** — the chat dock uses the shared `@lemon/universe-ui` feed and
   composer (also used in TimeLines). A board may stay standalone, project to Lemon Seasons,
   mirror to Lemon Universe TimeLines, or run `TIMELINES_SEASONS` pass-through; the last mode
   must not create duplicate Seasons notes.

## Performance & Telemetry Rule
Follow [`.agents/rules/performance-and-telemetry.md`](./.agents/rules/performance-and-telemetry.md):
single-query reads bypass transactions, access checks use `{ light: true }`, bulk inserts use `unnest()`,
server `fetch()` calls enforce `AbortSignal.timeout(...)`, hot FE loops run outside `NgZone` with cached
`DOMRect` hit-testing, and `.modal-backdrop` avoids `:has(...)` / `backdrop-filter: blur(...)`.

## Verification Gate
Never declare a feature done while `lint`, `sdk:test`, `api:test`, `api:build`, `web:build` fail.
No skipped/relaxed assertions. UI changes need a real board loaded in the running app.

## Preview & Verification Screenshots
Follow [`.agents/rules/preview-screenshots.md`](./.agents/rules/preview-screenshots.md):
`docs/preview*.png` are refreshed in batched `docs:` commits, never per UI tweak; check
screenshots and Chrome profiles live in the ignored `.verify/` and are never committed.

## Commit Granularity
Follow [`.agents/rules/commit-granularity.md`](./.agents/rules/commit-granularity.md):
`<type>(<scope>): <summary>`; never bundle schema, API, UI, docs and assets into one commit.
