# MoveMentor

A chess coach that teaches you from your very first move: lessons with Coach Remy, bots that
play at your level, Game Review after every game, and puzzles. It installs on a phone as an app
and works offline.

**Open it:** https://301210-cell.github.io/movementor/

- **iPhone:** open the link in Safari, tap Share, then "Add to Home Screen".
- **Android:** open the link in Chrome and tap "Install app" (or ⋮ menu, then "Install app").

Your progress is saved on your own device only.

## Build it yourself

```
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # the app in dist/
npm run deploy   # build, then publish dist/ to the gh-pages branch (GitHub Pages)
```

## Credits and licences

- Board: [chessground](https://github.com/lichess-org/chessground) (GPL-3.0).
- Engine: [Stockfish 19](https://stockfishchess.org/) via [stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0).
- Rules: [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause).
- Puzzles: the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0). The set was
  filtered and every solution re-checked with Stockfish by `scripts/build-puzzles.mjs`.

Because the board and the engine are GPL-3.0, MoveMentor is released under the GPL-3.0 too (see `LICENSE`).
