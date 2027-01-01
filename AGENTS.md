# LSL Website Project Guide

## Project Scope

This repository is the static Lantern Soccer League website deployed through GitHub Pages. Keep the production website in this folder. Preserve the existing HTML, CSS, and JavaScript module architecture unless an approved phase explicitly changes it.

## Current Architecture

- Root HTML files are page entry points; most mount shared navigation and footer containers and load one page-specific ES module.
- `js/` contains page controllers, data loading, statistical calculations, and interaction logic.
- `components/` contains shared renderers such as cards, tables, navigation, footer, media, and playoff brackets.
- `js/core/` holds shared logic and the page shell, `js/pages/` one controller per page, `js/models/` calculations, `js/features/` shared pieces, and `js/pulse/` everything that talks to Firebase.
- `css/base/main.css`, `css/base/components.css`, and `css/base/responsive.css` provide the established base; page-specific styles live in `css/pages/`. `css/base/modern-system.css` currently layers shared interface polish across most pages.
- `data/2024/`, `data/2025/`, and `data/2026/` separate `seniors/`, `juniors/`, and `inter-madrasah-soccer-tournament/`, each with the same ten standard JSON files. Shared global data and season-level metadata/media live under `data/shared/`. The original flat source files were kept in `.phase3-backup/20261108/` until the owner removed that folder on 2027-01-01; the original site folder still has a copy.
- `data/2027/` remains in its legacy season-level layout, including `projected.json`; projected/future data must not be mistaken for completed historical data.
- `media/` and `Logos/` hold local assets referenced by relative paths.
- `functions/`, `firebase.json`, `firestore.rules`, `js/pulse/firebaseConfig.js`, and the Pulse modules implement the current Firebase integrations.
- `.github/workflows/notifications.yml` runs `scripts/send-alerts.mjs`, the free notification sender. The owner does not want Firebase's paid plan, so alerts must keep working without Cloud Functions. GitHub's schedule skips many runs, so the owner's Google Apps Script (`scripts/google-timer.gs`) starts the workflow every 5 minutes.
- `service-worker.js` and `manifest.json` implement PWA caching and offline behavior.
- `scripts/bump-version.mjs` refreshes file versions; `scripts/checks/` holds the site checks. `docs/guides/` is for the league owner, `docs/technical/` for developers.
- `TObeDELETED/` holds unused files waiting for the owner to delete. Never load anything from it.

## Data Integrity Rules

- Never invent or estimate player, team, coach, match, award, or goalkeeper statistics. Use `N/A`, `Not recorded`, or a suitable empty state when source data is absent.
- Distinguish directly recorded values from derived values and document every formula.
- Preserve stable player/team/match IDs, aliases, awards, playoff configurations, IMST history, and projected data.
- Before any data migration, capture source counts and relationships, validate references, retain a recoverable copy, then compare post-migration counts and references. Re-run `node scripts/checks/validate-competition-data.mjs --runtime` after changing scoped data or the loader.
- Do not merge LSL Seniors/Juniors statistics with IMST statistics.

## Design Direction

Shared design tokens live in `css/base/modern-system.css`, with the site-wide visual system in `css/base/site-redesign.css`. Dark mode is primary: gray-charcoal canvas and section surfaces, dark-green controls, gold highlights, white/gray text, Inter-first system typography, and restrained 8px corners. A saved light theme remains available through the shared header toggle. The Inter-Madrasah mini-site keeps its independent navigation and content structure, and has its own blue, gray and white palette (dark and light) in `css/pages/imt-microsite.css`; do not use the league green and gold there. Preserve team/championship-specific colors.

Use the existing system font stack until a proposed font is approved and bundled or otherwise made reliably available. Use consistent, compact radii, clear typography, numerical alignment, keyboard focus, readable contrast, and responsive layouts. Respect reduced motion. Avoid unnecessary frameworks and animation workload.

## Runtime and Compatibility

- Keep paths relative for GitHub Pages project hosting under `/LSL/`.
- Keep Firebase user data out of static precache lists; preserve authentication, Firestore rules, push notifications, account features, and PWA behavior.
- Ensure normal navigation/reloads receive updated app assets without requiring a hard refresh.
- Use data-loader normalization rather than assuming every historical JSON collection is an array.

## Verification Standards

- Parse every edited JSON file and validate cross-file references.
- Run `node --check` on changed JavaScript modules, and `node scripts/bump-version.mjs` once after changing any CSS or JavaScript.
- Test pages through local HTTP, not only `file://`, when browser behavior is relevant.
- Check key interactions, console errors, media loading, desktop/mobile layout, keyboard access, and reduced-motion behavior for affected surfaces.
- Do not claim full-site verification from a narrow test.

## Phase Gate

Follow `docs/REDESIGN-ROADMAP.md`. Complete only the currently authorized phase, report the evidence and remaining risks, and stop for explicit project-owner approval before the next phase. A request to fix an issue does not approve a future phase.
