# Gridiron Pick'em — NFL Real-Time Tracker

A standalone Vite + React + TypeScript + Tailwind CSS application for tracking live NFL Pick'em matchups against the spread (ATS) or straight up, powered by ESPN's public scoreboard API.

## Features

- **Live ESPN Scoreboard Sync**: Pulls live scores, game status, broadcast info, betting odds, possession, down & distance, and Red Zone alerts every 25 seconds.
- **ATS & Straight Up Modes**: Toggle between Against-the-Spread (ATS) coverage and Straight Up scoring at any time.
- **Custom Spread Overrides**: Adjust any game's home point spread in `0.5` increments directly on the card, or reset back to ESPN's live line.
- **5-Part Record Tally**: Real-time `Won - Loss - Winning - Losing - Unplayed` tracking.
- **Resilient Persistence & Backup**: Automatically saves picks, custom spreads, and mode to `localStorage` (`nfl_pickem_data_v2`) with a 180-day cookie fallback, plus JSON export/import for transferring across devices.

## Development

Using Bun (or npm/pnpm):

```bash
bun install
bun run dev
```

## Build & Verify

```bash
bun run test
bun run build
bun run preview
```

The production bundle is emitted to `dist/` with relative asset paths (`base: "./"`), ready to deploy to any static host (Vercel, Netlify, Cloudflare Pages, GitHub Pages, or embedded in an iframe).
