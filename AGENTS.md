# VerySmallGames — project guide for Codex

## Start here

[VerySmallCode/VerySmallGames](https://github.com/VerySmallCode/VerySmallGames) is a static browser game collection. Read the current `index.html` and the relevant source files below before editing. Treat the checked-out code as the source of truth. Update this guide when setup or behavior changes.

- Work and test locally. **Use Git only when the user explicitly requests it**, and only for the requested operations. This includes read-only checks, staging, committing, fetching, pulling, pushing, switching branches and merging.
- When the user requests staging or a push, run `git add -A` from the repository root to include all new files, modifications and deletions. For a push, commit all pending changes on `develop` and push `develop` to `origin` first.
- For a release to `main`, wait for the `develop` push to succeed, then fast-forward `main` to that same commit and push `main`. Verify that both local and remote branches match. Keep `develop` checked out for ongoing work.
- Keep vanilla HTML, CSS, JavaScript, Canvas 2D and native browser APIs. Preserve direct opening from disk with the project files together. No build, packages, accounts, API keys or dedicated game server are required.
- Keep the Space Grotesk font embedded in `index.html` and its SIL Open Font License notice intact. Avoid reformatting the base64 data. Prefer small, readable changes.
- Keep `README.md` minimal. Use the VerySmallGames title, a linked bullet per game and a 320 × 180 preview from actual gameplay under each. Keep the 16:9 PNGs in `screenshots/`.
- For solo and multiplayer cards, crop actual gameplay screenshots to 16:9 and save them as 640 × 360 WebP files in `lobby/thumbnails/` (quality 80). Keep the full-size PNGs for the README. Quick Draw's card uses the HOLD scene.
- If a standalone Snake download is requested, bundle the necessary sources and license into `Snake.html` for delivery. Avoid maintaining a second implementation.

## Run and publish

Run `node dev.mjs` from the repository root. In VS Code, Ctrl+click the printed [live preview](http://127.0.0.1:8000/) link. If the preview is already running, the command prints the links again and exits. Saves to game assets reload the page and reset the session. For multiplayer testing, use [manual refresh](http://127.0.0.1:8000/?manual) in each tab. Stop a foreground server with Ctrl+C. Only the local server injects live reload and the design scripts for supported `?preview=` URLs. It binds to loopback and uses no packages.

For design work, open [Snake](http://127.0.0.1:8000/?preview=snake), [Quick Draw](http://127.0.0.1:8000/?preview=quick-draw), [BigSnake](http://127.0.0.1:8000/?preview=big-snake), [Ink Tide](http://127.0.0.1:8000/?preview=ink-tide) or [Mini Cars](http://127.0.0.1:8000/?preview=mini-cars). Snake opens with four players and Mini Cars with six. The other three previews open with eight players and expanded scoreboards. All start paused with the real game views and simulated chat without a relay. Use **Preview** at the bottom left to change game or scene. **Live** runs the game engine against simulated opponents. Press **H** to hide or restore the panel, or double-click to restore it. Reloading rebuilds the scene selected in the URL from its starting values. Run `node tests/preview.cjs` to validate the fixtures.

Alternatively, open `index.html` directly or run `python -m http.server 8000 --bind 127.0.0.1` from the repository root. The Windows Python launcher also supports `py -m http.server 8000 --bind 127.0.0.1`. Multiplayer still needs internet access to the relay.

GitHub Pages publishes from **`main` → `/ (root)`** at [verysmallcode.github.io/VerySmallGames/](https://verysmallcode.github.io/VerySmallGames/). Use relative paths. Keep the default domain and the case-sensitive `/VerySmallGames/` path. Leave personal-site settings and DNS alone. After an authorized release, check the Pages deployment and reload all playing clients so they use the same version.

**Before every release to `main`**, keep the design previews available locally through `dev.mjs`. Verify that the production HTML contains no preview loader, the published site excludes the preview scripts and styles, and adding `?preview=snake` to the production version opens the normal home screen. Keep the loader in `dev.mjs` and the GitHub Pages exclusions in `_config.yml`.

## Architecture

| Files | Responsibility |
| --- | --- |
| `index.html` | Screen markup, shared chat, dialogs, font, stylesheet and classic script order. |
| `lobby/pond-pal.svg`, `lobby/pond-pal.png` | Pond pal favicon and matching 180 × 180 PNG fallback. |
| `lobby/ui.js`, `lobby/style.css` | Entry, avatars, icons, player lists, game cards, chat rendering and shared layout. |
| `lobby/buttons.js`, `tests/buttons.cjs` | Shared button feedback and activation. Run `node tests/buttons.cjs` for simulated interrupted presses and pointer capture. |
| `lobby/pond.css`, `lobby/VerySmallGames.svg`, `lobby/pond.svg`, `lobby/fly.svg` | Pond menus, wordmark and scenery for home, join, lobby voting and solo selection. Keep the games' themes independent. |
| `core/games.js` | Catalog, online player limits, name cleaning and Blob worker creation. |
| `core/app.js` | Page lifecycle, input, active screen, worker messages, copy code, rematches and chat focus. |
| `core/session.js` | Host clock, socket, lobby membership, votes, snapshots, kicks, timeouts and host migration. |
| `core/directory.js` | Worker-side public lobby discovery, listing updates, expiry and reconnection. |
| `games/snake/`, `games/quick-draw/`, `games/big-snake/`, `games/ink-tide/`, `games/mini-cars/` | Game engines, views, themes and assets. BigSnake uses Snake's engine. Both BigSnake and Ink Tide share Snake's arrow and swipe controls. |
| `tests/session.cjs` | Dependency-free worker tests with a simulated relay and clock. |
| `dev.mjs` | Local development server only. |
| `preview/scenes.js`, `preview/controls.js`, `preview/controls.css` | Loopback-only design scenes, simulated opponents and preview controls. Keep these out of normal sessions. |

Use classic scripts with relative paths for `file://` compatibility. `createWorker()` serializes the catalog's engine factories, limits, name cleaner and `runSession` into a Blob. Keep worker functions self-contained. They cannot close over page variables. Keep simulation and networking in the worker because Brave throttles background tabs. Hidden pages skip drawing and repaint on return. A browser can still suspend a worker.

Every game must support offline solo practice. Register its ID, display name, online player range, short multiplayer description, thumbnail, engine and view in `core/games.js`. Solo cards show the online range and explain how to play and win against other players. Load the scripts and stylesheet in `index.html`. Provide a matching section ID with an `.overlaySlot` for the shared results and a header with the matching `data-title`. Scope the theme to the game. Keep the shared lobby independent of each game's art.

- Engine factories return `start`, `input`, `tick`, `delay`, `result`, `remove` and `valid`. Optional `resume` rebuilds a match after migration if it cannot continue in place. Store replicated data in `state.match`. A truthy input result requests immediate publication. Snake queues turns for its next tick.
- View factories run on first use and are reused across sessions. They receive an input callback and expose `render(state, me)`, `key(key)`, `summary(match)` for solo results and a `colors` palette for chat. Match chat markers by player ID using the match slot `i` when available, otherwise roster order. Each view draws gameplay changes independently of the shared UI signature. Include new displayed state in the appropriate signature.
- Solo starts in `ready`. The first input starts the round with `first` set to true in the engine. **Play again** sends an input without a value. Handle both initial and replay inputs without accidentally triggering a move or shot.
- Review initialization, validation, disconnections, takeover, rematches and rendering together when changing replicated data.

## Lobby and rounds

- Show button press feedback only while held. Suppress native context menus on buttons and preserve them in text fields. Pointer activation requires a matching press, release and click over the same button. Clear interrupted presses and keep keyboard and assistive activation available.
- The name field and avatar picker move together between home, join and the solo chooser. Start with the green frog and keep the chosen avatar across menus. Keep the lobby chat readable as it moves between the light menu and each game.
- The home screen’s **Changelog** opens a dialog. Keep the dated entries in `index.html` under `#changelog`, newest first, with one short description each.
- Player names are optional. Trim typed names and limit them to 14 characters. **Create lobby** and **Join lobby** assign a random name when blank. The host adds a numeric suffix to resolve generated name collisions and rejects duplicate typed names, ignoring case. Keep avatar changes available. **Play solo** uses `Player` locally when blank. Leave the input empty in both cases. Solo selection lists every game automatically and never opens a socket.
- Lobbies default to private. Turn on **Public lobby** before creating one to list it. **Join lobby** shows open public lobbies and a separate code field. Selecting **Join** on a row bypasses the field. Keep code entry available even when discovery is unavailable. Reset the switch after leaving.
- One lobby supports 32 members and one shared match. Use an eight-character lobby code. New players can join while voting or between rounds. Joining between rounds returns everyone to the chooser. Reject duplicate names, full lobbies and active-round joins clearly. Spectator joins and concurrent matches are outside the current scope.
- Everyone including the host votes by selecting a game. Selecting it again removes the vote. Disable incompatible games, explain the player requirement and clear invalid votes when membership changes. All members choosing the same eligible game triggers a cancellable 3, 2, 1 countdown. No second Ready step.
- After a match, everyone must choose **Play again** for a rematch. Allow **Undo ready** during the countdown. Any player's **Back to lobby** returns everyone to selection. **Leave** exits only that player. Keep one remaining player in the lobby.
- The host can confirm removal from the lobby roster or the in-game player list. Kicks remove a connection, without a permanent ban. The crown marks the host.
- Keep the same chat across games, rematches and host changes. Each connected client retains its last 100 messages locally, with no replay to newcomers. Clear on exit. Limit messages to 200 characters. Use plain text for names, results and chat. Enter sends and keeps focus. Escape or clicking outside restores controls. Keep the simulation moving while typing.

## Games

**Snake** supports 2–4 online players or offline solo. Keep its Left bank design with a peach checkerboard, geometric black wordmark, clear space beside the title and red, blue, yellow and green player slots. The fixed 36 × 24 grid uses an 864 × 576 canvas and 24-pixel cells. Scale proportionally. In multiplayer, place compact scores above chat on the left, let chat fill the remaining board height and match chat markers to snake colors. Move scores and chat below the board at 780 px or narrower. Solo keeps the score below the board.

- Use arrows or swipes. Solo starts and restarts on a direction. Queue at most two turns and reject immediate reversals.
- Reserve the multiplayer readiness row and enough room for hints on narrow screens so the board and chat stay still through elimination, results and rematches.
- Start at four cells. Each apple gives one point and two extra segments over successive moves. Accumulate growth and spawn food on free cells. All snakes share `max(75, 150 / (1 + 0.02 * match.apples))` milliseconds per step. Reset growth, speed and scores each round.
- Resolve moves simultaneously. Walls, bodies, head swaps and multiple heads entering a cell are lethal. Tails are free only when vacating that tick. Remove eliminated bodies. Last survivor wins, simultaneous elimination draws, and clearing the board ends play.

**BigSnake** supports 2–32 online players or offline solo. `games/big-snake/arena.js` supplies the shared Snake engine with a 96 × 54 grid, eight-cell snakes, 32 separate starting rows and a minimum of 16 apples. The worker receives these settings as JSON. Above four players, multiply the speed increase per apple by four divided by the starting player count. Keep the 75 ms minimum interval. A dense board can exceed 16,000 characters, so the session accepts up to 40,000 per packet.

Use the Right rail layout with a dotted cream board, black apples and colorful segmented snakes. Identify the local player in the score list only. Match score and chat marks to each snake's slot. Keep compact scrollable scores above collapsible chat on the right, and stack them beneath the board on narrow and portrait screens. Solo shows score and length below the board.

**Quick Draw** supports 2–32 online players. Wait for the green DRAW signal, then tap the scene or press Space. The host chooses a private 1.8–5.5 second delay. Each client times its own response against the displayed signal. The host accepts one shot per player up to 3 seconds, allowing 600 ms extra for delivery. Early shots score −1 and missed shots −2 internally. Lowest valid time wins, equal best times draw, and no valid times produces no winner. Client-reported times are for casual play.

Quick Draw also supports offline practice. Tap or press Space to start, then react to the green signal. Show the reaction time and best valid time for this practice session. Early taps and misses give feedback without affecting the best time. Retry with Space or **Play again**. Returning to the chooser ends the session.

Quick Draw uses the Open sky layout. Keep the red HOLD sun and green DRAW signal centered between the scores and collapsible chat. Match the player marks in both lists. On narrow or portrait screens stack the scene, chat and scores. Keep the target, scoreboard and chat at stable heights throughout play, results and rematches. Reserve room for readiness and scroll extra rows inside the scoreboard. Use the actual eight-player HOLD preview for the README and game card.

**Ink Tide** supports 2–8 online players or untimed solo practice. Arrows, WASD or swipes steer. Space stops on land. Returning to any shore seals a trail. Losing a trail sends the player back to their last safe tile and freezes them for three seconds. Show a 3–2–1 countdown and discard movement during the freeze. The host tracks remaining milliseconds in `cool` and releases movement on the first tick at or after three seconds. A completed cut claims its trail and water unreachable from puffers. Split simultaneous enclosures by distance from the closing trails.

Use the Chart table layout with the territory bar and match timer above the map. Show hatched territories, matching score and chat colors, smiling players and red puffers. Keep the two-tile shore playable along the ruler. Place compact standings and collapsible chat to the left on desktop and below the map on portrait screens. Solo hides the timer and chat.

- Use the 60 × 32 interior for scoring. The two-tile sand border never scores. Each map character is water (`.`), neutral ground (`#`) or the owner's color slot (`0`–`7`). Keep slots stable across host changes. Departed players' territory becomes neutral ground and still counts toward completion.
- Solo ends at 75% coverage. Multiplayer ends at 75% or two minutes. Rank by exact tile count and draw on equal top scores. Validate scores against the map, including the total covered area.

**Mini Cars** supports 2–6 online racers or a solo time trial. Complete three laps of Chicane. Hold Up or W to accelerate, steer with Left/Right or A/D, brake with Down or S and drift with Space. Phones use simultaneous steering and pedal buttons. Keep the wide track and compact coupes. Place the standings above collapsible chat in a compact right column, below the controls in portrait. Leave driving room on the grass beyond both kerbs. Grass slows cars progressively and the dark outer rails block them. The preview's Live scene drives the other five cars locally.

- The worker advances three physics steps per 50 ms snapshot. Keep the distance along the curve unwrapped across laps, and use the same path for drawing and collisions. The first car to finish wins. Clear held controls on blur, chat focus and host migration. The optional engine `pause(match)` hook clears stale input before migration countdown without restarting the race.
- Test the solo clock, overtaking, kerbs, contacts, six-player rematches and migration with `node --test tests/*.cjs`. Check multi-touch on a real device when available.

## Relay and failover

- [Konsumer Signal Worker](https://github.com/konsumer/signal-worker) broadcasts packets to other connections on the same path. Use `wss://signal.konsumer.workers.dev/ws/minigames-v1-` plus the code, with `hello` protocol 1. Old Snake rooms are separate. Initial and retry handshakes share `hello()`.
- The public directory uses the separate `minigames-v1-public` path. Only browsers on the join screen and hosts of joinable public lobbies connect. Public listings disclose the code, host name, avatar and player count. Never send private lobby codes, chat, rosters or game state to this channel. Preserve the `listed` flag across host changes. Withdraw during countdown, play, host exit or when full. Advertise roughly every four seconds and expire silent listings after twelve seconds.
- Treat relay data as untrusted. Keep size limits, snapshot validation and safe text rendering. The relay provides no account authentication, guaranteed uptime or protection against impersonation. Anyone with the code can connect. Keep secrets out of the client and chat.
- The host is `state.players[0]`. It broadcasts full snapshots. Guests send choices and inputs scoped to session, epoch, round and ballot. Chat travels separately. Only the host clock advances play. Heartbeats run about every 1.5 seconds. Remove silent guests after roughly 10 seconds.
- On clean host departure, promote the next connected player in join order. On silent loss, the first candidate waits about 4.5–5 seconds, then backups stagger by 900 ms. Increment the epoch and reject stale boards. Preserve identities, code and chat.
- Resume active Snake or BigSnake after a three-second countdown if at least two snakes remain alive. Keep color slots, positions, food, scores, pending growth and shared speed. Quick Draw restarts the interrupted attempt with a fresh random delay after the countdown. No new vote is needed.

## Verification

Run `node --test tests/*.cjs` from the project root for all local suites, or `node tests/session.cjs` for simulated solo, voting, capacity, removal, migration, rematch and game checks. Use real browser tests for these additional cases.

1. Open from disk. Exercise every game in solo mode. For Snake, check double growth, speed reset, swipes and restart. For Quick Draw, verify early shots, hits, timeouts, best time and replay. Check stable game and chat positions on desktop and narrow screens.
2. With distinct names, try split votes, cancellation, a late arrival, duplicate names, a fifth player disabling Snake, and a 33rd player. Verify both host and guest views.
   Check public discovery, one-click joins, private code entry, and listing removal and return around a match and host handoff.
3. Compare Snake positions and scores, rapid turns, simultaneous apples, head collisions, elimination and rematches. In Quick Draw test early shots, mistimed shots, taps, Space, ties and timeout.
4. Send HTML-like text both ways. Verify one plain-text copy per client, the message limit, focus, cursor arrows, Escape, click-away controls and history across a game switch.
5. Check host kicks and both voluntary and abrupt host loss. Try losing the first backup. Switch Brave tabs during play and verify the host repaints on return.

Report what was actually tested. Distinguish simulated checks, browser tests, public relay tests and physical cross-device tests.
