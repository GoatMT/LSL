# Project Overview

## Purpose

Lantern Soccer League (LSL) is a static multi-page league platform for seasons, standings, matches, player/team/coach records, awards, media, playoff brackets, the Hall of Fame, and the separate Inter-Madrasah Soccer Tournament (IMST). The site also includes account-backed community features and a link to the separate Lantern Rush game.

## Runtime

- Static HTML/CSS/ES modules, with no frontend framework or build step detected in the site root.
- GitHub Pages-compatible relative URLs are a core deployment requirement.
- Firebase is used for selected dynamic/account features; `functions/` contains Cloud Functions.
- A service worker implements network/cache behavior and offline diagnostics.

## Maintenance

See [the source map](../../README.md) for the working folders and [page inventory](PAGE-STRUCTURE.md) for entry points. The frontend has no build step. Run `node scripts/check-site.mjs` from the site folder for local checks. The package manifest under `functions/` is for backend code.

## Main Entry Points

Page entry HTML files mount `#site-navbar`, `#page-root`, and `#site-footer`. Each page usually loads a dedicated module that imports shared layout, data, and domain helpers. The home page controller is `js/pages/home.js`. `js/core/layout.js` draws the shared navigation and footer and registers the PWA. `js/core/config.js` centralizes site navigation, season lists, data file names, and playoff rules.

## Current Data Architecture

- 2024-2026 are split into Seniors, Juniors, and IMST folders with ten standard JSON files per folder. Shared global data and season metadata/media are under `data/shared/`.
- IMST's original nested source model is preserved inside its competition folder's `tournament.json`; the shared loader keeps it isolated from LSL league statistics.
- 2027 remains in the legacy season-level layout, including its projected data.
- Original 2024-2026 flat data and shared global files are recoverable from `.phase3-backup/20261108/` in the original site folder (removed from this copy on 2027-01-01).

## Current Known Constraints

- Player data is partly duplicated in team rosters and `players.json`; `js/core/dataLoader.js` merges them and canonicalizes aliases.
- 2027 files are largely projected or placeholder-season records and must remain distinct from verified completed results.
- Shared CSS loads before page overrides. Keep feature-specific styles out of the shared bundles and preserve the independent IMST palette.

## Source of Truth

Use this folder as the canonical website source. Treat the GitHub Pages URL and public repository as deployment/reference targets, not alternate local edit locations.
