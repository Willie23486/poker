# WilliesLabs

A local No-Limit Hold'em decision guide for exploring baseline mixed strategies, pot odds, hand strength, board texture, and preflop opening ranges.

## Run locally

Double-click or run the included launcher:

```bash
./start.sh
```

Or start the server directly:

```bash
python3 -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080).

No installation or build step is required.

## Test

Run the poker-engine checks with:

```bash
./test.sh
```

The app uses deterministic Monte Carlo simulation for showdown equity against the selected opponent range. Its action mix and model weight remain educational strategic guidance, not equilibrium-solver frequencies.

## Features

- Ordered preflop-to-river action history that adjusts the modeled opponent range
- Separate player stacks with automatic effective-stack and SPR calculation
- Editable 13×13 opponent range plus tight, standard, loose, and random presets
- Range and bet-size comparison mode
- Decision trainer with persistent score and streak tracking
- PokerStars/GGPoker-style hand-history paste import
- Replayable saved spots with names, notes, tags, duplication, and export
- Bundled transparent reference checks in the Range explorer

## Important limitation

WilliesLabs is an educational decision model, not a true equilibrium solver. Exact GTO outputs require a complete game tree, ranges, bet-size abstraction, rake/ante structure, and iterative solving. Tournament mode offers only a simplified ICM-pressure adjustment, not a payout-aware ICM calculation. Do not use the app as a claim of solver-certified frequencies or as a substitute for responsible bankroll decisions.
