# Ember Clash — a two-player fighting game

[![Make the best two-player fighting game](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Rezzrizz25/makefun-best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Rezzrizz25/makefun-best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)

Play make.fun bounties with me: https://make.fun/r/v4m1pbv2

Bounty: https://make.fun/bounty/best-two-player-fighting-game-20261129-1200

A complete, original two-player fighting game that plays offline in a desktop
browser from its own files. Two fighters share one keyboard on one screen:
pick your fighter, trade blows, block, jump, dash and fire off specials until
someone takes the round. Health bars, a round timer, best-of-3 rounds, hit
sparks, screen shake and synthesized sound — no network requests, no build step.

## Play

Open `game/index.html` in desktop Chrome (or serve the repo root with
`node serve.ts` and open http://localhost:8080).

- Player 1: A/D move, W jump, S block, F light attack, G heavy attack, H special.
- Player 2: Arrow keys move/jump/block, K light attack, L heavy attack, ; (semicolon) special.
- First to take 2 rounds wins the match. R restarts, Esc pauses.

## How it is built

- `main.ts` (Node 22, standard library only) hands the game in: it copies
  `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`
  with `buildDossier` from `vendor/makefun-game.ts`.
- `game/` is plain static files: `index.html` plus its own JavaScript
  modules — fighter state machines, hitboxes, combat, canvas rendering and
  synthesized WebAudio sounds. No library, no network request.
- `screenshots/` holds real renders of the game's own code in a browser;
  the first by name is the cover.

## License

MIT — see [LICENSE](LICENSE).
