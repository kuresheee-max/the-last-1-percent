# The Last 1%

A browser survival game set inside a late-90s family PC. A download is stuck at 99%. Keep the machine alive as pop-ups, phone calls, and interruptions pile up. The objective is to survive as long as you can, not to reach 100%.

[Play the practice demo](https://old-domain-staging.old-domain-online.workers.dev/last/)

## Run it locally

Download and extract [the complete source ZIP](./the-last-1-percent-source.zip). It contains the playable HTML, styles, art, audio, and the same tests in their runnable layout. This repository also exposes the main JavaScript and test source for quick review. No dependencies, accounts, or API keys. Serve the extracted folder over HTTP (the game uses JavaScript modules), then open http://localhost:8000.

```sh
python3 -m http.server 8000
```

Choose **Start Run**. Use mouse, touch, or keyboard. Close or swipe ordinary windows aside, finish actions in critical windows before time runs out, and pause with Escape.

## How it works

- `engine.js` advances a seeded simulation in fixed 100 ms steps. Interruptions grow more frequent as a run goes on.
- `app.js` connects game state to the desktop interface, input, and pause behavior. The UI and assets are served statically.
- `npm test` runs the Node test suite without installing dependencies. It covers timer boundaries, encounter sequencing, independent window controls, and long-run difficulty.

This is only the standalone practice edition. It does not include the Old Domain arcade, the production leaderboard, or any backend services.
