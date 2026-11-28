# AI Exchange 2026: Quiz & Digital Bingo

## Event Identity

**AI Exchange 2026 — FAST FORWARD**
 *From AI Adoption to Enterprise-Wide Transformation*

The FAST framework:

| Letter | Theme |
 |---|---|
 | **F** | Find Opportunities |
 | **A** | Adopt AI |
 | **S** | Share & Scale |
 | **T** | Transform Together |

This app is a local, single-session event game: attendees (onsite or online) join one shared session, answer quiz questions after each presentation segment, fill personal 4×4 Digital Bingo boards, and compete for three awards. All data is mock/local — no external APIs or credentials.

## Project Overview

A local-only hybrid event game with one authoritative Node server and a local SQLite database. A host operates the event from a control page, participants play on phones or laptops, and a shared event screen displays the state for the room. The server owns deadlines, accepts at most one timely answer per participant per question, finalizes unanswered cells, calculates results, persists state, and broadcasts snapshots to every connected client.

## Current Technology Stack

- **Frontend:** React 18 + TypeScript, Vite, Tailwind CSS, Socket.IO client
 - **Backend:** Node.js, Express, Socket.IO, better-sqlite3 (WAL mode)
 - **Tests:** Vitest (domain + state-machine + ack-wrapper suites) plus a scripted end-to-end flow script
 - **Persistence:** local SQLite at `data/demo.sqlite` (auto-created on first run)

## Project Structure

```text
 client/
 index.html SPA shell (title, theme color)
 vite.config.ts Vite config (root=client, /socket.io + /api proxy to :3001)
 tailwind.config.js Semantic AI Exchange 2026 color palette
 postcss.config.js
 public/
 ai-exchange-2026-banner.png Image A (event banner)
 ai-exchange-fast-forward-hero.png Image B (neon hero graphic)
 src/
 main.tsx Route switch by pathname (/, /play, /screen, /host)
 styles.css Global AI Exchange 2026 theme (design tokens + all component styles)
 components/Shared.tsx Shell, Card, Pill, Button (loading), Empty, ConfirmDialog, HowToPlay, ConnectionStatus
 components/Avatar.tsx AvatarGlyph (built-in tiles) + ParticipantAvatar (photo or glyph)
 components/Celebration.tsx Confetti celebration (correct answer / Bingo / podium); respects prefers-reduced-motion
 pages/JoinPage.tsx Public header (brand only, no nav), full-width Image A hero + fade, FAST strip, join card (flexible ID + avatar), continue-session
 pages/PlayerPage.tsx Quiz / Bingo / Leaderboard tabs, in-flight answer guard, celebration, player-side ceremony view
 pages/ScreenPage.tsx Shared event screen (Image B on waiting + final states), fullscreen API, ceremony stages
 pages/HostPage.tsx Host dashboard (state-driven controls, confirmations, feedback, question management, ceremony controls)
 hooks/useGame.ts Snapshot/player state + reconnect-on-connect + stale-session cleanup + targeted avatar updates
 services/socket.ts Socket.IO client + emitWithAck (5 s acknowledgement timeout)
 data/avatars.ts Built-in avatar set (original, event-appropriate) + avatar resolver
 i18n/en.ts, th.ts Strings
 types/game.ts Client-side shared types
 server/
 src/index.ts Express + Socket.IO server, host action wrappers (ack-based)
 src/services/gameService.ts Authoritative game logic (join/ID rules, avatars, questions, ceremony)
 src/services/eventStateService.ts State machine table (HOST_ACTIONS) + ceremony stage order
 src/services/catalogService.ts Server-authoritative presenter/question management (emergency content editing)
 src/services/avatarService.ts Built-in avatars + validated photo avatars (MIME, magic bytes, 200 KB)
 src/services/bingoService.ts Board creation, cell marking, line detection
 src/services/scoringService.ts Time-based scoring + streak bonuses
 src/services/leaderboardService.ts Quiz/Bingo ranking + award selection
 src/data/seedCatalog.ts Seed content: 8 presenters × 3 questions (24 total)
 src/repositories/database.ts SQLite schema + queries + catalog seed
 src/types/domain.ts Server domain types (incl. AwardCeremonyStage)
 tests/
 domain.test.ts Scoring, Bingo lines, awards (original, preserved)
 hostActions.test.ts State machine, double-action rejection, reset, stale sessions, late answers
 participantId.test.ts Flexible participant ID rules, idempotent/case-insensitive join, no duplicates
 avatars.test.ts Avatar validation (MIME, magic bytes, size), built-in fallback, photo storage
 catalog.test.ts Content management: CRUD, payload validation, active/answered protection, renumbering
 ceremony.test.ts Ceremony stage order, no recalculation, skip, restart, guards
 ack.test.ts emitWithAck behaviour (ack, timeout, no double-settle)
 e2e-flow.mjs Scripted end-to-end verification against the running server (45 checks)
 data/
 demo.sqlite Local demo database (created on first run)
 ```

## Branding Assets

Two supplied event images were found at the repository root as `poster.png` and `logo.png`. No code referenced them, so they were renamed to meaningful names and moved into Vite's public directory (served from the project root, no absolute or machine-specific paths):

| Asset | Original | Final location | Dimensions | Used on |
 |---|---|---|---|---|
 | Image A — event banner | `poster.png` | `client/public/ai-exchange-2026-banner.png` | 1774 × 887 PNG (~1.9 MB) | Join page hero; Host page compact banner |
 | Image B — neon hero | `logo.png` | `client/public/ai-exchange-fast-forward-hero.png` | 824 × 462 PNG (~430 KB) | Shared Screen waiting state; Shared Screen final awards |

Recommended replacement dimensions if the images are updated later:

- Image A: **1774 × 887** (2:1) or larger; keep the Seagate logo and FAST row unobstructed.
 - Image B: **824 × 462** (≈16:9) or larger; keep the circular neon rings centered.

Both are rendered with `width: 100%; height: auto;` (original aspect ratio preserved, no cropping, no stretch) and meaningful `alt` text. Vite copies `client/public/` to `dist/` on build, so the same relative paths work in development and production.

## Installation
Requirements: Node.js 20+ and npm.

```bash
 npm install
 ```

## Text Bundle

Export the project files into one readable text file. Text files are stored as UTF-8; binary assets such as PNG images are stored as Base64. Dependencies, build output, local databases, secrets, and temporary files are excluded.

```bash
 npm run bundle:export
 ```

This creates `project-bundle.txt` in the project root. To reconstruct the project into a new folder:

```bash
 npm run bundle:extract -- project-bundle.txt ../ai-exchange-restored
 ```

Extraction verifies each file's SHA-256 checksum and refuses to write into a non-empty destination.

## Environment Variables

| Variable | Default | Description |
 |---|---|---|
 | `PORT` | `3001` | HTTP/Socket.IO server port |
 | `DATABASE_PATH` | `./data/demo.sqlite` | SQLite file location |

See `.env.example`. The dev server proxies `/socket.io` and `/api` from the Vite port (5173) to `3001`, so the client always talks to the same-origin origin.

## Local Development

```bash
 npm run dev
 ```

Starts both the game server and Vite concurrently. The SQLite file is created locally at `data/demo.sqlite`.

- Game server: http://localhost:3001
 - Client (all pages): http://localhost:5173

## Available Scripts

| Script | Command | Description |
 |---|---|---|
 | `npm run dev` | `concurrently …` | Run server + client together |
 | `npm run dev:server` | `tsx watch server/src/index.ts` | Server only (hot reload) |
 | `npm run dev:client` | `vite --host 0.0.0.0` | Client only |
 | `npm run build` | `tsc -b && vite build` | Type-check + production build to `dist/` |
 | `npm test` | `vitest run` | Automated test suites |
 | `node tests/e2e-flow.mjs` | — | Scripted end-to-end check against a running server |

## Local URLs

| View | URL |
 |---|---|
 | Join Page | http://localhost:5173/ |
 | Player Page | http://localhost:5173/play |
 | Shared Event Screen | http://localhost:5173/screen |
 | Host Page | http://localhost:5173/host |
 | Health check | http://localhost:3001/api/health |

## Mock Host Access

- **Host PIN: `2468`** — a demo-only UI gate. The PIN is validated per Socket.IO connection (a host refresh re-authenticates with the stored flag); it is **not** production security.
 - The Server remains authoritative: every host action is also checked against the state machine and the host flag on the server.

## Complete User Flow

### Before the event
 1. `npm install`, then `npm run dev`.
 2. Open **Host** (`/host`) and enter PIN `2468`. The event is in `WAITING`.
 3. Open **Shared Event Screen** (`/screen`) on another window or second display. It shows the AI Exchange 2026 branding (Image B), the join URL (auto-detected from the host), and the connected participant count.
 4. Optionally add simulated participants (Add 10 / Add 50) and test one real Player connection.

### Joining (flexible participant ID rules)
 The participant ID (labelled "GID / Participant ID") is **always handled as a trimmed string** — it is never converted to a number, so leading zeroes are preserved.

**Rules** (validated identically in client and server): 1–64 characters; letters, numbers, spaces, hyphens, underscores and dots; must not start with a separator symbol.

| Input | Result |
 |---|---|
 | ` 045123 ` (spaces) | Trimmed to `045123` → valid |
 | `045123` (leading zero) | Valid, stored as text |
 | `ABC-101`, `user.name`, `team_42` | Valid (letters/numbers with separators) |
 | `a…` over 64 chars | Truncated to 64 chars → valid |
 | `-lead`, `.dot`, `_under` (leading symbol) | `INVALID_ID` with a friendly message |
 | `has!symbol` (unsupported symbol) | `INVALID_ID` |
 | Empty / whitespace only | `INVALID_ID` |
 | Existing active ID (any casing, e.g. `AbC-1` / `abc-1`) | `PLAYER_RESUMED` — the existing player is restored, **never duplicated** (case-insensitive match) |
 | New ID | `PLAYER_CREATED` — new player + board + session token |
 | Event already completed | `EVENT_NOT_ACTIVE` |

**Avatars:** every participant picks an avatar on the Join page — one of 8 curated, original built-in avatars (event-appropriate; no third-party characters), or an **optional** camera/photo upload. Uploaded photos are cropped to a square and resized to ~256 px in the browser, then strictly validated on the server (known image MIME + real magic bytes + max 200 KB) before being stored in the local SQLite demo database. Privacy note shown in the UI: a captured photo is stored locally for this event only (demo). Picking a built-in avatar again removes the stored photo.

Flow:
 1. A participant opens the Join page, enters a name + participant ID (or selects **Join as Demo Player**, which bypasses ID validation with a generated guest ID) and picks an avatar (built-in or photo).
 2. Client validates the ID rules and processes the photo if provided. The server re-validates the same rules (the client check is UX, the server is authoritative).
 3. The join is **idempotent**: a new ID creates exactly one player (guarded by the case-insensitive unique index `participants_active_employee_nocase_unique` on active participants, so even a concurrent double-click cannot duplicate); an existing ID resumes the same player and its session is taken over by the latest browser.
 4. The acknowledgement returns `status` (`PLAYER_CREATED` / `PLAYER_RESUMED` / `INVALID_ID` / `EVENT_NOT_ACTIVE`) plus the player and a session token. Resuming an existing ID is **not** an error — the UI shows a friendly "continuing with the existing player session" notice before redirecting.
 5. The token is stored in `localStorage`; the participant is redirected to `/play`.
 6. Refreshing (or a socket reconnect) restores the session from the token; if the session was reset, the client clears its stored token and offers joining again. The Join page also has a **Continue as previous player** button for this case.
 7. **Old development data:** stale records from previous runs (including a valid GID) now simply resume instead of erroring. To fully clear the current demo event (participants, boards, answers, wins), the host uses **Reset demo** — this is a safe, current-event-only reset and does not require deleting the database file.

### Presentation
 1. The Host selects the current presenter (segment) and starts the event.
 2. The Shared Screen shows presenter name, title, and segment position; players see a waiting message ("The Quiz begins after this presentation.").
 3. The host controls timing manually — the quiz never starts automatically.

### Quiz
 1. The Host selects **Start next question**. The server starts the authoritative countdown (20 s), the question appears on player devices, the shared screen, and the host page simultaneously.
 2. Participants choose one of four answers. Each participant can submit **once**; a second submit is rejected by the server. Rapid double-clicks are prevented client-side (in-flight guard) and server-side.
 3. The server records the choice, server submission timestamp, and response time.
 4. When the timer expires (or the host reveals early), the server closes the question; unanswered participants' board cells are locked.
 5. The host reveals: the server calculates correctness, base score, streak bonus, total score, and cumulative response time, updates Bingo cells, and emits the result.
 6. The Shared Screen shows the correct answer, distribution, correct %, fastest correct player, and new Bingo calls.
 7. The host shows the leaderboard, then advances to the next question or the next presenter.

### Digital Bingo
 - Each board: 16 unique question numbers out of 24, randomized.
 - **Correct answer** → matching PENDING cell becomes **CORRECT** (neon green ✓).
 - **Wrong answer** → matching PENDING cell becomes **LOCKED** (red ×, permanent).
 - **No answer** → cell is locked when the question closes.
 - A question not on the board has no Bingo effect (scoring still applies).
 - A completed row/column/diagonal is recorded once with a server timestamp; one answer can complete multiple lines. New lines trigger a short celebration on the player's device and a "BINGO!" announcement on the shared screen, and update the First Bingo / Bingo Master standings.

### Leaderboard
 - Quiz ranking: total score ↓, cumulative response ms ↑, join time ↑.
 - Bingo ranking: line count ↓, cumulative response ms ↑, join time ↑.

### Event completion + award ceremony
 1. The host ends the event (with confirmation). The server closes any active question, locks participation, and calculates the awards **once** (`quizChampion`, `firstBingo`, `bingoMaster`). The event is now `COMPLETED` and the award ceremony stage is `AWARDS_READY`.
 2. **The host controls the ceremony** (never automatic): **Start award ceremony** → the shared screen and players enter `CEREMONY_INTRO` ("The winners of AI Exchange 2026…"), then each **Advance** reveals one award on stage — Bingo Master → First Bingo → Quiz Champion — ending on the **Final Podium** (top-3 quiz players in a 2-1-3 podium, all three award cards, final top 5, closing slogan). **Skip to podium** jumps straight to the final view (allowed even from `AWARDS_READY`), and **Restart** replays the staged presentation from the intro.
 3. Advancing **never recalculates or alters awards** — the presentation is deterministic server state, and every client (including late joiners and refreshes) always renders the current stage from the snapshot.
 4. The host may inspect the award preview (live, from the snapshot) and reset the demo.

### Resetting the demo
 - **Reset demo** (Host, dangerous section, confirmation required) clears all participants, sessions, boards, answers, and wins, and returns the event to `WAITING`. Connected clients receive `participant:cleared` (stale player sessions clear themselves) and a fresh snapshot.

## Player Guide

- Join at `/` (name + employee ID, or Demo Player).
 - Tabs: **Quiz** (answer the active question — one submit only), **Digital Bingo** (your board: green ✓ correct, red × locked), **Leaderboard** (top players, your row highlighted).
 - The `?` button opens **How to play** (5-step flow + award rules), on mobile and desktop.
 - Connection status is shown in the header; if the socket drops, the client shows "Reconnecting" and automatically restores your session when it returns.

## Host Guide

Sections (top to bottom):

1. **Event Status** — current state, presenter, question, players, answers, question progress, remaining time, total completed Bingo lines, next valid action.
 2. **Question management** (toggle, "✎ Question management") — emergency content editing during the event: add/edit/delete presenters, add/edit/delete/reorder questions, with per-question "correct answer" radio and four answer options. Safety rules (server-enforced): while a question is live it is locked (reveal first); once a question has answers its content can never be edited or deleted (history protection); after the event ends all editing closes. Deleting a question renumbers the remaining pool so bingo boards stay contiguous.
 3. **Award ceremony controls** (visible after the event ends) — Start / Advance / Skip to podium / Restart, all acknowledgement-based.
 4. **Question Controls** — Start event, presenter/segment selector, Start next question, Pause/Resume timer, Reveal answer, Show leaderboard, Next question/segment.
 5. **Simulation Controls** — Add 10/50, Remove simulated players (confirmation), accuracy (40/60/80 %), fastest/slowest response seconds, Simulate active question.
 6. **Event Controls (destructive, grouped separately)** — End event, Reset demo (both require confirmation). Reset clears participants/answers/boards/**avatar photos** but **keeps** the presenter/question catalog.
 7. Side panel: live quiz leaderboard, latest Bingo winners, live award preview (populated after End Event), and a compact event banner (Image A).

Every host button: disables while a request is in flight, shows a loading label (e.g. "Revealing Answer…"), and reports the server's result as a toast (success) or error note. Invalid actions are disabled with a tooltip explaining why; the server still rejects them with a clear message.

## Shared Screen Guide

- **Waiting** — Image B hero, event name + slogan, join URL (auto-detected: `window.location.origin`), participant/connected counts, QR placeholder.
 - **Presentation** — segment number, presenter title/name, "Listen carefully. The Quiz begins after this presentation."
 - **Question** — large question text, four answer options, large countdown timer, live submitted-answer count + progress bar.
 - **Result / Leaderboard** — correct answer, explanation, distribution bars, correct %, fastest correct, latest Bingo calls, top 5.
 - **Final** — Image B panel, Quiz Champion / First Bingo / Bingo Master cards, final top 5, closing slogan.
 - **Fullscreen** — the "⛶ Fullscreen" button uses the browser Fullscreen API (`requestFullscreen`/`exitFullscreen` with the `fullscreenchange` listener); the button label reflects the current mode.
 - The screen updates live via Socket.IO and fully restores its state after refresh or reconnection (the snapshot carries everything, including awards).

## Quiz Scoring Rules

- Correct: `round(500 + (1000 − 500) × remainingMs / totalMs)` (remaining clamped to ≥ 0).
 - Wrong / unanswered / late: 0 points.
 - Streak bonus (consecutive correct): 2 → +100, 3 → +200, 4+ → +300. A miss resets the streak.
 - The server uses its own clock and the question `startedAt`/`deadline`, so scoring is identical for every client.

## Digital Bingo Rules

See "Digital Bingo" under Complete User Flow. Lines are rows, columns, and the two diagonals; each line is recorded exactly once (`INSERT OR IGNORE` on `bingo_wins`).

## Award Rules

- **Quiz Champion** — highest final score (tie-break: lowest cumulative response time, then earliest join).
 - **First Bingo** — earliest server-timestamped line completion; absent when nobody completes a line.
 - **Bingo Master** — most completed lines (tie-break: lowest cumulative response time); absent when no lines exist.
 - Awards are deterministic: repeated reads of the same state return identical results (covered by tests).

## Simulation Guide

- **Add 10 / Add 50** — create clearly labeled "Demo Player" participants (employee IDs `DEMO-001`…). Available from any state except after completion.
 - **Remove simulated players** — confirmation dialog; removes only simulated participants (real players are untouched) and clears their stale sessions.
 - **Simulate active question** — submits an answer for each simulated participant that has not yet answered, with the chosen accuracy and a random response time between the fastest/slowest bounds. Only works while a question is active **and the timer is running** (resume a paused timer first). Simulated answers go through the exact same server rules as real players.

## Button and State Behavior

Host controls allowed per event state (server-enforced; the UI mirrors this table to disable controls):

| Host action | WAITING | PRESENTATION | QUESTION_ACTIVE | QUESTION_RESULT | LEADERBOARD | COMPLETED |
 |---|---|---|---|---|---|---|
 | Start Event | ✅ | — | — | — | — | — |
 | Select Presenter | ✅ | ✅ | — | ✅ | ✅ | — |
 | Start Question | — | ✅ | — | ✅* | — | — |
 | Pause / Resume Timer | — | — | ✅ | — | — | — |
 | Reveal Answer | — | — | ✅ | — | — | — |
 | Show Leaderboard | — | — | — | ✅ | — | — |
 | Next Question / Segment | — | ✅ | — | ✅ | ✅ | — |
 | End Event | — | ✅ | ✅ | ✅ | ✅ | — |
 | Add / Remove Simulated | ✅ | ✅ | ✅ | ✅ | ✅ | — |
 | Simulate Answers | — | — | ✅ (timer running) | — | — | — |
 | Start / Advance Ceremony | — | — | — | — | — | ✅ (stage-dependent) |
 | Skip to Podium | — | — | — | — | — | ✅ (not from podium) |
 | Restart Ceremony | — | — | — | — | — | ✅ (after start) |
 | Reset Demo | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

\* `Start Question` from `QUESTION_RESULT` starts the *next unplayed* question of the current segment (already-played questions are never replayed; when all are played, the host is told to move on).

Every asynchronous control follows the same pattern: disable → emit with acknowledgement → update UI only after the server responds → re-enable; a 5-second acknowledgement timeout shows a friendly error instead of hanging.

## Reconnection Behavior

- **Player:** the session token in `localStorage` is re-sent on every socket `connect` (including after a server restart). If the token no longer exists (after a reset) the client clears it and shows the join prompt. A reset also pushes `participant:cleared` so open player tabs self-clear.
 - **Host:** `sessionStorage` flag + PIN re-authentication on connect; server state is authoritative, so the host dashboard restores to the correct state after refresh.
 - **Shared Screen:** the initial `snapshot` (and every subsequent broadcast) contains the full event state, participants, boards, winners, and awards — the screen always restores correctly after refresh.
 - **Timer:** the deadline is persisted; on server restart `restoreTimer()` re-arms the countdown, or closes the question immediately if the deadline already passed.

## Troubleshooting

| Symptom | Likely cause / fix |
 |---|---|
 | A button is disabled | It is only enabled in its valid state (see the table above) — the tooltip explains why. While any other action is in flight all controls are disabled to prevent double actions. |
 | "No response from the server…" toast | The acknowledgement timed out (5 s). Check the server console and that only one server instance is running on port 3001. |
 | Socket connection is lost | The header shows "Reconnecting". The client auto-reconnects and re-syncs; if the server was restarted, refresh to re-arm the session. |
 | A player cannot rejoin | After **Reset demo** the old token is invalid by design — use the Join page again. Duplicate employee IDs among *active* participants are rejected. |
 | An answer cannot be submitted | One answer per question (a second submit is rejected by design), the question isn't active, or the window closed — each case shows a specific error message. |
 | The Shared Screen is not updating | Confirm it is connected (top-right pill), and that the browser tab is not suspended; snapshots also arrive on every state change and on each client disconnect. |
 | Mock participants are not answering | "Simulate active question" only works while a question is active **and the timer is running**. Resume the timer first if it is paused. |
 | Images are not loading | Confirm the dev server serves `client/public/` (both images return 200 in the project root build). After renaming images, update the `src` attributes in [`JoinPage.tsx`](client/src/pages/JoinPage.tsx:1), [`ScreenPage.tsx`](client/src/pages/ScreenPage.tsx:1) and [`HostPage.tsx`](client/src/pages/HostPage.tsx:1). |
 | Port already in use | Stop the other process, or set `PORT=3002` (and update the Vite proxy target in `client/vite.config.ts`). Vite will auto-increment its own port if 5173 is taken. |
 | SQLite database is locked | The server runs in WAL mode (single writer). Close other apps with the DB open, or stop the server before touching `data/demo.sqlite`. |

## Demo Walkthrough (≈ 8 minutes)

1. **Setup (1 min).** `npm run dev`. Open `/host` (PIN `2468`), `/screen` in a projector window, and `/` on a phone/laptop.
 2. **Join (1 min).** Join as a real player (name + employee ID) — note the participant count tick on the shared screen. Click **Add 10** simulated players.
 3. **Presentation (1 min).** Start Event → select the first presenter → note the shared screen shows presenter, title, and "The Quiz begins after this presentation."
 4. **Quiz (2 min).** Start the next question. Answer on the player device; click **Simulate active question** (80 % accuracy). Watch the submitted-answer counter and progress bar.
 5. **Reveal (1 min).** Reveal answer → point out the correct answer, distribution bars, correct %, and fastest correct. Show Leaderboard → note score + streak.
 6. **Bingo (1 min).** Continue questions (Simulate → Reveal → Next). At 80–90 % accuracy a Bingo line typically completes within a few questions; watch the BINGO! call and the player's green cell.
 7. **Finish (1 min).** End Event (confirm) → present the three award cards + final top 5 on the shared screen. Mention **Reset demo** to repeat the show.

**Extra edge cases to demo if time allows:** rapid double-clicking an answer button (second submit rejected), trying to start a question twice (rejected), revealing twice (rejected), refreshing all three pages mid-event (all restore).

## Automated Tests

```bash
 npm test # vitest suites
 node tests/e2e-flow.mjs # requires the server running (npm run dev)
 ```

- `tests/domain.test.ts` — time-based scoring, streaks, leaderboard tie-breaks, row/column/diagonal detection, multiple lines, duplicate line prevention, First Bingo, Bingo Master tie-break.
 - `tests/hostActions.test.ts` — authoritative transition table; double start/reveal/end rejection; "select a presenter first" ordering; late-answer rejection (expired deadline + after reveal); restart restore of an expired question; simulation only during an active question with a running timer; one `bingo:new-winner` event per new line; reset clears state, emits `participant:cleared` exactly once, and leaves no stale sessions; deterministic awards; join lock after completion.
 - `tests/participantId.test.ts` — flexible ID rules (accept/reject boundaries, leading zeroes, trimming, 64-char truncation), idempotent join (create once, resume with same token), case-insensitive dedup (one row in DB), name fallback to the ID, post-completion join lock, per-participant tokens.
 - `tests/avatars.test.ts` — built-in ID whitelist + default fallback; photo validation (unknown MIME, empty, > 200 KB, spoofed magic bytes); valid PNG stored and resolved as a data URL; built-in pick removes the photo again; payload shape guards.
 - `tests/catalog.test.ts` — seed content (8×3), presenter/question CRUD with payload validation, live/answered-question protection (edit, delete, presenter delete), reordering + renumbering, post-completion edit lock.
 - `tests/ceremony.test.ts` — full stage order with one `ceremony:stage` broadcast per stage, awards never recalculated while presenting, skip-to-podium, restart without changing winners, and guards for every out-of-order action.
 - `tests/ack.test.ts` — `emitWithAck` resolves with the server ack exactly once, resolves with a timeout error when the server never responds, and reports the event name for debugging.
 - `tests/e2e-flow.mjs` — 45-check scripted walk of the whole demo flow against the live server (auth, flexible-ID join/duplicate/reconnect, simulation rules, full question lifecycle with double-action rejection, results, awards, reset, host gating).

Tests use a throwaway SQLite database (`tests/.tmp-test-<pid>.sqlite`, set via `DATABASE_PATH` in `vitest.config.ts`) and never touch the real `data/demo.sqlite`.

## Manual Test Checklist

- [ ] Join with a name + employee ID → redirected to `/play`, board visible.
 - [ ] Join as Demo Player twice → two separate guest participants (buttons stay disabled while joining).
 - [ ] Duplicate employee ID → visible error, no duplicate participant.
 - [ ] Refresh Player/Host/Screen mid-event → all three restore their state.
 - [ ] Rapid double-click an answer → accepted once, second rejected with a message.
 - [ ] Double-click Start Question / Reveal / End → second attempt rejected server-side.
 - [ ] Answer after timeout → rejected ("The answer window has closed").
 - [ ] Pause the timer → Simulate Answers refuses until resumed.
 - [ ] Reset demo with no confirmation → dialog appears; after confirm all pages return to WAITING.
 - [ ] Remove simulated players → real players remain, dialog used.
 - [ ] Fullscreen button on the shared screen enters/exits fullscreen correctly.
 - [ ] Wrong host PIN → error shown on the PIN card.
 - [ ] No participants connected → shared screen shows 0 joined, no crashes.
 - [ ] No Bingo winner → final screen shows "No Bingo winner" for those awards.

## Deployment

- **Client:** `npm run build` (type-check + Vite) emits a static SPA into `dist/`, which can be served by any static host (Nginx, a CDN, etc.). Routing is plain pathname based (`/`, `/play`, `/screen`, `/host`), so the static host should fall back unknown paths to `index.html` (SPA fallback) to keep deep links working.
 - **Server:** the client itself is frontend-only (no game state is kept on the client beyond a session token — see Browser-Side Storage), but the real-time game state is owned by the local Node/Socket.IO server in `server/`. The SPA therefore cannot run as a purely static deployment: the server must be running and reachable by the browser (same-origin, or CORS + WebSocket support), and the Vite proxy targets in `client/vite.config.ts` must point at it. The server entry is `server/src/index.ts` (run with a Node/TypeScript runner such as the `dev:server` script).
 - **Environment:** server configuration is entirely via `PORT` and `DATABASE_PATH` (see `.env.example`); no client-side environment variables are used.
 - **Database:** the SQLite file is created automatically at `DATABASE_PATH` on first run; it is a single-writer (WAL) local file and should not be shared between server instances.
 - **No Docker or external services** are part of this project by design (local demo deployment only).

## Browser-Side Storage

- `localStorage` — `ai-exchange-token` (the player's session token) and `ai-exchange-player-id`; used to restore a player's session after refresh/reconnect and cleared automatically when the server no longer knows the session (e.g. after a demo reset).
 - `sessionStorage` — `host-auth` flag for the host tab's PIN authentication (per-tab, cleared on close).
 - No other browser storage (IndexedDB/cookies) is used; no credentials, API keys, or secrets are stored in the browser — only the opaque session token and a participant ID.

## Known Limitations

- Single local demo session (no multi-event tenancy); single-host control.
 - Host PIN and the `localStorage` session token are demo credentials, not security.
 - The SQLite file is not encrypted; it is a local convenience store.
 - The QR code on the waiting screen is a placeholder (no QR generation library added).
 - The Tailwind build prints a benign "content option" warning (Tailwind resolves the config from a different cwd); styles are verified in the built output and the warning does not affect rendering.
 - Vite dev mode only; there is no production server deployment in this repo.

## Production Recommendations

- Real authentication/authorization (Entra ID or equivalent) instead of the demo PIN; per-tenant sessions.
 - A managed database with migrations, backups, and read replicas.
 - Rate limiting and input validation hardening; audit logging for host actions.
 - Accessibility review (contrast, keyboard navigation, screen-reader labels) and load testing for a real audience size.
 - Deployment review (HTTPS, CDN for assets, health checks/observability, graceful shutdown).

##
Important Technical Decisions and Findings

1. **Server-authoritative state machine.** The original code allowed a few "silent no-ops" (e.g. `nextQuestion` from `COMPLETED` could resurrect a finished event) and swallowed host errors client-side. A typed `HOST_ACTIONS` table now lives in [`eventStateService.ts`](server/src/services/eventStateService.ts:1); every host service call runs `assertHostAction` first and throws a human-readable message, which the ack wrapper surfaces in the UI. The UI disables the same actions (single source of truth imported by `HostPage`), so both layers agree.
 2. **Acknowledgement-based host actions.** Previously all host controls were fire-and-forget with a fake "Command sent" toast and *no error feedback*. All `host:*` events now resolve a `{ ok, result }` / `{ ok: false, error }` acknowledgement, and `emitWithAck` (5 s timeout) drives loading states. A subtle Socket.IO positional-argument pitfall was fixed: handlers must detect whether the last client argument is the ack function (no-payload emits pass the callback as the first argument).
 3. **Player answer guard.** A `useRef` in-flight flag plus the server's single-answer rule makes rapid double-clicking safe; the second submit surfaces as a real message, not an error state.
 4. **Reconnection correctness.** `useGame` now re-runs token restoration on every socket `connect` (previously only on mount), and `participant:cleared` (emitted on reset/remove-simulated) clears stale player sessions. The join flow also broadcasts a snapshot so the shared screen's participant count updates immediately.
 5. **Awards in the snapshot.** Awards are computed when the event completes and included in every snapshot — the shared screen no longer relies on a host-authenticated `host:get-awards` call that would fail after a page refresh.
 6. **Timer edge cases.** `restoreTimer()` closes an already-expired question on restart; `answer()` now rejects late submissions even when the timer is paused (the deadline is persisted, not just a live `setTimeout`).
 7. **Start Question robustness.** Starting a question from `QUESTION_RESULT` now auto-selects the next *unplayed* question in the segment (previously it could try to replay a finished question), and "all questions played" is a clear, recoverable state.
 8. **Images.** The two supplied brand images are the only visual identity source; they are served from `client/public/` with meaningful names, used with `object-fit`-safe sizing (width 100 % / height auto), and no logos or event text have been recreated or altered in code.
 9. **Theme.** Centralized CSS design tokens implement the black/near-black + neon-green direction; glow is reserved for primary CTAs, the active answer, completed Bingo cells, winner announcements, and major headings. Body text stays white/silver for projector readability. Typography uses a single corporate family (Inter) across the app.
 10. **Flexible participant ID join / resume.** The ID is normalized (trimmed, ≤ 64 chars, letters/numbers with `. _ -` and spaces, never converted to a number so leading zeroes survive) and validated identically in client and server. Join is idempotent via a **case-insensitive** partial unique index (`participants_active_employee_nocase_unique`, `lower(employeeId)`) plus a `SQLITE_CONSTRAINT_UNIQUE` catch that resumes the winning record on a race. Rejoin returns `PLAYER_RESUMED` instead of an error, and the session token is taken over so the latest browser wins. The unique constraint is scoped to *active* participants within the local demo database (single-event scope by construction).
 11. **Route-aware header.** The Join page renders `PublicJoinHeader` (brand only — the nav links are removed from the DOM, not hidden), while Player/Host/Screen keep the standard `Shell` nav. Host and Screen authorization is enforced by the server per connection, so removing the public links has no security effect.
 12. **Join page hero.** Image A is rendered full-viewport-width (`width:100%; height:auto`, aspect ratio preserved) inside a `position:relative; overflow:hidden` section with a 34% CSS gradient fade (`join-hero__fade`) that blends the banner into the page background; the duplicated "From AI Adoption to Enterprise-Wide Transformation" heading was removed from the DOM (the phrase already appears in the banner artwork).
 13. **Server-owned catalog.** The presenter/question catalog moved from a hardcoded client module to the SQLite database (`presenters`/`questions`), seeded exactly once on first run (idempotent on restart). All gameplay reads and the emergency content editor go through `catalogService`, which validates every mutation and enforces the active/answered protection policy — the client's static `eventData` module no longer exists.
 14. **Host-controlled award ceremony.** The final award presentation is now an explicit, host-driven state machine (`AWARDS_READY → CEREMONY_INTRO → REVEAL_BINGO_MASTER → REVEAL_FIRST_BINGO → REVEAL_QUIZ_CHAMPION → FINAL_PODIUM`) stored in the event session, so every client (including late joiners and refreshed screens) always renders the same stage. Awards are computed once at `endEvent` and the ceremony only *presents* them — advancing/skipping/restarting never recalculates winners.
 15. **Avatars with a security posture.** Built-in avatars are IDs only (whitelisted, default `nova`). Photo avatars are processed in the browser (center-crop → 256 px → JPEG ≤ 200 KB) and re-validated on the server against the real magic bytes (the browser-supplied MIME is not trusted) before storage in the demo-only SQLite file; the UI states that photos are stored locally for the event only.
 16. **Subtle motion.** View/page transitions, staged award reveals, and a confetti celebration (correct answer, new Bingo line, final podium) are CSS/transform-only, pointer-events-free, and fully disabled under `prefers-reduced-motion`. No animation is required to read or operate the app.
