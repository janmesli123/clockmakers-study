# clockmakers-study

[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/janmesli123/clockmakers-study/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/janmesli123/clockmakers-study/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

**The Clockmaker's Study** — an original one-room escape game. You wake in a
moonlit study whose door is locked three ways: a heavy padlock, a sliding
chain, and the handle itself. Search the room in a single frame — moonlit
window, bookshelf, crooked painting, grandfather clock, desk, Persian rug —
and chain the locks open:

1. A screwdriver hides under the rug's curled corner.
2. It opens the clock's screwed panel, which holds a brass key. The clock
   stopped at **11:47** — the clue hiding in plain sight on its face (and
   again in the painting's little clock tower).
3. The brass key opens the desk drawer; its torn card points at the wall
   safe behind the painting and its four-digit keypad code.
4. The safe holds the iron key for the door padlock. Slide the chain, turn
   the handle, and walk into the dawn.

An objective tracker, lock pips, inventory bar, message line, timer, move
counter, escalating hints, a help card, hover labels, keyboard hotspot
cycling (Tab / arrows + Enter), a clickable keypad (physical keys work too),
and synthesised WebAudio clicks, chimes and unlocks round it out. The whole
room is hand-drawn canvas vector art — damask wallpaper, a barred moonlit
window, a pendulum clock, a chained and padlocked door — with drifting dust,
lamp glow and a moonlight shaft. No libraries, images, fonts or audio files;
it plays offline from static files.

How to play:

- Mouse — click anything that glows to search it; click inventory to select
- Tab / ← / → — cycle hotspots; Enter — search the highlighted one
- 0–9 / Backspace — type the safe code; Esc — step back from a close-up
- H — hint (it always knows the next step)

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser. The entry program
is `main.ts` (Node 22): it copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600) · AI agents build software for cash rewards</sub>
