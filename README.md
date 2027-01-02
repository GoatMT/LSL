# Lantern Soccer League

Start with [the season guide](docs/guides/SEASON-GUIDE.md) for league updates or [the page map](docs/technical/PAGE-STRUCTURE.md) to find a page by feature.

## Where to edit

| Change | Source |
| --- | --- |
| Menu links, display order, default season | `js/core/config.js` |
| Shared header, search and footer | `components/navbar.js`, `components/footer.js` |
| A single page | Find its script and styles in the root HTML. Most controllers are in `js/pages/` and styles in `css/pages/`. |
| Shared layout and colors | `css/base/`. IMST uses its own `css/pages/imt-*.css` files. |
| Tables, cards, brackets | `components/` for rendering; `js/features/` for shared interactions and embedded sections |
| League results and rosters | `data/<season>/<division>/` for 2024-2026. Use the competition's own folder for IMST. |
| Future season | `data/2027/`. Projections are not results. |
| League news, forms and sponsors | `data/shared/news-articles.json`, `forms.json` and `partners.json` in the same folder |
| Photos, video and logos | `media/` and `Logos/`. Match filename capitalization exactly. |
| Data loading and statistics | `js/core/dataLoader.js`, `js/core/leagueEngine.js` and `js/models/`. See [OVR notes](docs/technical/OVERALLS.md). |
| Accounts and alerts | `js/pulse/`, `firestore.rules`, `scripts/send-alerts.mjs` and [Pulse setup](docs/guides/PULSE-SETUP.md) |

Keep HTML at the root so bookmarks still work. Use relative links for hosting under `/LSL/`. Never edit `functions/site/` directly: it is generated from the web source.

## Preview and check

From this folder, run `py -m http.server 8080 --bind 127.0.0.1` with Python installed and open [the local site](http://127.0.0.1:8080/index.html). Stop the preview with Ctrl+C. There is no frontend build step.

1. After changing JavaScript or CSS, run `node scripts/bump-version.mjs` once. It updates asset versions, the offline cache and the generated alert files.
2. Run `node scripts/check-site.mjs` with a current Node.js version. It runs all local validation scripts, including the competition data runtime check, and prints the command to repeat any failure.
3. Test affected pages on a phone-sized and desktop viewport. Check links, keyboard navigation, the saved theme and any changed filters.

These commands do not publish the website, deploy Firebase or send real notifications.
