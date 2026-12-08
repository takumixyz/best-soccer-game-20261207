# Turbo Turf — five-a-side arcade football

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/takumixyz/best-soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/takumixyz/best-soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

An original five-a-side soccer game that plays offline in a desktop browser from its own
files — no libraries, no network requests, just a canvas, ES modules and a fixed-step
simulation. You steer **Ember** (orange) against the **Wave** (blue) over two halves:
a striped pitch, two netted goals, a scoreboard and a clock, kickoffs after every goal,
half time with the sides swapped, and a full-time result screen. First to the final
whistle wins the bragging rights.

## Play it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open the page, click (or press Enter) to kick off.

- **Move** — WASD or the arrow keys. You steer the ringed player; the ring follows the ball,
  so you are always on the man who matters.
- **Sprint** — hold Shift.
- **Shoot** — Space, or click toward where you want the shot to go (the pointer aims).
- **Pass** — K (or X) plays the ball to your best-placed teammate.
- **Pause** — P or Esc; leaving the tab pauses too.

Your teammates hold a formation that leans toward the ball, press in pairs when you lose
it, and your keeper tracks the ball on his line, rushes loose balls in his box, parries
what he cannot hold and clears what he catches. The Wave play by exactly the same rules.

## The match

- Two halves of 75 seconds; the clock runs only while the ball is in play.
- A goal brings a short celebration, then a fresh kickoff from the centre spot.
- At half time the teams swap ends. At full time the result screen names the winner
  (or the draw) and offers a rematch.
- Arcade rules keep the game flowing: the ball bounces off the touchlines instead of
  going out — only the goal mouths are open. Defenders who stay tight to a dribbler can
  poke the ball loose; a fast ball deflects off field players, while keepers parry or catch.
- Little synthesized sounds (a kick's thump, the whistle, a goal jingle) are made with
  WebAudio — no audio files.

## How it is built

- `game/` — the playable game as static files: `index.html` and ES modules under
  `game/src/` (`config` tuning, `random` seeded RNG, `input`, `world` the match
  simulation, `render` the canvas drawing, `shots` the deterministic screenshot scenes,
  `main` the boot and loop). The simulation is DOM-free and every random choice runs
  through the seeded generator, so `?seed=N` always plays the same match and
  `?shot=start|play|end&seed=N` stages the exact frames in `screenshots/`.
- `main.ts` — the entry program (Node 22, standard library only): copies `game/` and
  `screenshots/` to the output and writes `dossier.json` for the judge with the vendored
  library in `vendor/makefun-game.ts` (copied from the kit unchanged).
- `screenshots/` — three real renders of the game's own code: the title screen, open
  play at 0–0 with nine seconds gone, and the full-time screen of the staged match
  (Ember 1–0 Wave).

Submitted to make.fun on 2026-12-08 for the
[best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
