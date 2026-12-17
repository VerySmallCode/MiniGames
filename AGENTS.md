# MiniGames — project guide for Codex

## Start here

[VerySmallCode/MiniGames](https://github.com/VerySmallCode/MiniGames) currently contains Snake, a single-file browser game for friends playing on different devices over the internet. It also supports offline solo play. Read the current `index.html` before editing. Treat the checked-out code as the source of truth and update this guide when behavior or setup changes.

- Edit **`index.html`** at the repository root. It contains the entire game. Use **`Snake.html`** for a standalone download if requested. Avoid maintaining a second copy in the repository.
- Keep the game easy to share. Use vanilla HTML, CSS, JavaScript, Canvas 2D and native browser APIs. Preserve direct opening from disk and deployment without a build step, package installation, login, API key or dedicated game server.
- Favor small, readable changes. This version has no SMS or data URL size budget. Prioritize readable code over reducing character count.
- Keep the embedded Space Grotesk font and its SIL Open Font License notice intact. Avoid reformatting the large base64 font string or unrelated code.

## Run and publish

Open `index.html` directly, or serve the repository root for local testing.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000/). On Windows, `py -m http.server 8000 --bind 127.0.0.1` also works if the Python launcher is installed. The HTTP server only serves files. Multiplayer still uses the external WebSocket relay.

GitHub Pages publishes from **`main` → `/ (root)`** at [verysmallcode.github.io/MiniGames/](https://verysmallcode.github.io/MiniGames/). The organization keeps the game separate from the owner's personal homepage. Keep the default Pages domain and the `/MiniGames/` project path. Leave personal-site settings and DNS alone. Use relative paths for any future local resources.

Make and test updates on `develop`. Push work in progress to `origin/develop`. Merge `develop` into `main` only when the changes are ready for release. After an authorized deployment, check the Pages deployment and reload all playing clients so they run the same version.

Always stage all project files from the repository root with `git add -A` before committing. Include new files such as `AGENTS.md`, modifications and deletions. Check `git status --short --untracked-files=all --ignored` for anything left out and verify the working tree is clean after pushing.

## Where to make changes

There are two JavaScript contexts inside `index.html`. Search for function names within the right block. Names such as `begin`, `input`, `clean` and `exit` appear in both.

| Area | Entry points | Responsibility |
| --- | --- | --- |
| Embedded worker, `<script type="text/plain" id="engine">` | `self.onmessage`, `init`, `connect` | Owns the socket and simulation. The host worker is authoritative. |
| Rules and clock | `stepMs`, `schedule`, `advance`, `tick`, `turn`, `fruit`, `endIfNeeded` | Movement, simultaneous collisions, apples, growth, speed and round end. |
| Lobby and networking | `setReady`, `readyOrSync`, `receive`, `sync`, `valid`, `acceptBoard`, `maintain`, `tryTakeover` | Readiness, board replication, validation, timeouts and host migration. |
| Main page script | `launch`, `startWorker`, `draw`, `render`, `layout`, `addMessage` | Creates a Blob worker, handles input, renders the latest snapshot and manages chat. |

Keep timing and networking in the worker. An earlier main-thread timer made the entire match lag when the host switched tabs in Brave. Hidden pages skip drawing and repaint on return. A browser can still suspend a tab or worker. Test this in a real browser.

`render()` redraws the board, then compares a signature before rebuilding the rest of the UI. Include any new displayed state in that signature. When adding replicated state, review initialization, reset, snapshot validation, host takeover and rendering together.

## Player experience and rules

- Ask for a player name on entry. Names are trimmed, limited to 14 characters and unique within a room ignoring case. Offer **Create room**, **Join room** and **Play solo**.
- Support 2–4 online players. Share the eight-character room code. New players may join in the lobby or between rounds. Reject full rooms and mid-round joins clearly.
- Every player, including the host, presses **Ready** before the first round and each rematch. Show individual status under the board and the ready count. Allow **Undo ready** until everyone is ready. Require at least two players, then automatically count down 3, 2, 1. Clear readiness for the next round.
- Solo starts or restarts with an arrow key or swipe. It needs no WebSocket connection, multiplayer countdown or chat.
- Center the game. Keep the logical grid fixed at **36 × 24** on every device. The canvas is 864 × 576 with 24-pixel cells. Scale it proportionally with CSS. Keep scores below the bottom wall and chat on the right, moving below the game at widths of 780 px or less.
- Keep the pixel art, purple background, distinct snake colors and strong contrast. Use explicit dark text on light inputs and buttons. A previous inherited text color made the player name and Create room label almost invisible.
- Arrow keys and swipes steer. Queue up to two turns and reject immediate reversals. The snake keeps moving while the player types.
- Snakes start four cells long. Each apple gives the eater **one point and two extra segments** over successive moves. Accumulate pending growth for consecutive apples. Spawn food on unoccupied cells.
- Every apple eaten by anyone adds 2% of the starting speed to **all** snakes. The shared interval is `max(75, 150 / (1 + 0.02 * state.apples))` milliseconds. At 50 apples speed reaches twice the initial speed. Reset speed, scores and growth for a new round.
- Resolve moves simultaneously. Walls, occupied bodies, head swaps and multiple heads entering one cell are lethal. A tail cell is free only if it vacates that tick. Remove eliminated bodies. Last survivor wins, simultaneous elimination is a draw, and clearing the board ends the round.

## Networking and failover

- [Konsumer Signal Worker](https://github.com/konsumer/signal-worker) broadcasts messages to other connections on the same path. The endpoint is `wss://signal.konsumer.workers.dev/ws/snake-v1-` plus the room code. GitHub Pages serves the HTML. The relay forwards messages. The host simulates the match.
- The room path contains `v1`, while the current `hello` handshake uses **version 2** for Ready and chat compatibility. Keep these distinct. Update both the initial and retry handshakes if the protocol changes.
- Guests send `key` and `ready` messages. The host sends full `board` snapshots. Board positions are stored as `x + y * W`, with the head at `body[0]`. Scope readiness changes to the session, epoch and round. A guest ping can wake a delayed host, but only the host clock advances play. Heartbeats run about every 1.5 seconds. The host drops silent guests after roughly 10 seconds.
- `state.players[0]` owns the match. Preserve each player's ID and color slot `i` when reordering. On a clean host exit, the next connected player in join order takes over. On silent loss, the first candidate waits about 4.5–5 seconds, with backups staggered by 900 ms. Increment the epoch and reject stale boards.
- Preserve the room code, round, positions, food, scores, pending growth and shared speed. Resume an interrupted active round after a three-second countdown if at least two snakes remain alive. This is a continuation, so there is no second Ready vote. Keep the room available if only one player remains.
- Chat travels separately from snapshots. Render sender names and messages as plain text. Limit messages to 200 characters and retain the latest 100 locally. Preserve chat across rounds and host changes, and clear it on leaving. While the input is focused, arrows edit text. Enter sends and keeps focus. Escape or clicking outside restores steering.
- Treat relay data as untrusted. Keep message validation, size limits and safe text rendering. Anyone who knows the code can connect to the relay room. The relay provides no account authentication or guaranteed uptime. Keep secrets out of the client and chat.
- If expanding beyond four players, review `LIMIT`, spawn positions, colors, avatar artwork, lobby text, scoreboard layout and snapshot validation together.

## Verification before handoff

Run checks relevant to the change. With Node installed, this optional syntax check parses both inline scripts from the repository root.

```sh
node -e "const h=require('node:fs').readFileSync('index.html','utf8');const a=[...h.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];require('node:assert').equal(a.length,2);for(const m of a)new Function(m[1]);console.log('Both scripts parse')"
```

1. **Solo** — Open offline, start, eat, turn, crash and restart. Check double growth, speed reset and high contrast at different window sizes.
2. **Lobby** — Run two to four clients using distinct names. Test one unready guest, one unready host, undo, a late arrival, a departure, a duplicate name and a fifth player. Repeat the Ready check after a round.
3. **Gameplay** — Compare positions and scores across clients. Test rapid turns, simultaneous apples, head-on collisions, waiting after elimination and rematches.
4. **Chat** — Send from host and guest, including text containing HTML. Verify one plain-text copy per client. Test cursor arrows, Enter, Escape, click-away steering and narrow-screen layout.
5. **Failover** — With three or four clients, test Leave and an abrupt host disconnect separately. Check the same room and board resume, then start a rematch. Try losing the first backup as well.
6. **Background behavior** — In Brave, switch the host to another tab while two other players keep moving. Check updates on their devices and repaint when the host returns.

Earlier tests used Node worker threads, a local relay and simulated input. Those test helpers were separate from the game. Report what you actually ran and distinguish local checks from live browser, public relay and cross-device testing.
