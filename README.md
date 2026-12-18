# Lanternfall — Duel of the Night Market

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Leoyen1/makefun-card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Leoyen1/makefun-card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Once a year the night market opens between dusk and dawn, and its three
gates are held by three duelists. Lanternfall is a complete card battler:
build a board of paper foxes, stone lions and one very patient dumpling
golem, trade blows with an AI rival, and snuff out their lantern-light
before they snuff out yours.

## How to play

- Spend energy (◆, refills and grows each turn up to 6) on creatures and
  spells from your hand. Click a card, then a glowing slot or target.
- Creatures attack once a turn and trade damage. **Swift** strikes the
  turn it arrives, **Guard** must be attacked first, **Drain** restores
  your hero's light. Arrival effects spark, summon, rally and heal.
- Three gate-keepers in a row — Old Fen, Madame Vesper and the Lantern
  King — each with a themed deck, more light and sharper instincts.
- Fully keyboard playable: **1–7** select a card, **←/→** choose a
  target, **Enter** confirm, **E** end turn, **R** restart, **M** mute,
  **H** help.
- Score rewards damage, snuffed creatures, fast wins and light to spare.

## Run it

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

The game is static files under `game/` with zero network requests and
zero external assets: card art is CSS gradients and glyphs, every sound
is a WebAudio synth tone, and fireflies drift on a canvas behind the
table. Source is split by job under `game/src/` — `cards.js` (the card
catalogue, decks and rivals), `audio.js` (pentatonic synth), `main.js`
(engine, AI duelist, input and rendering), `style.css`.

Hand-in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to the output and writes `dossier.json`.

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
