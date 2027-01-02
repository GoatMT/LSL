# Page and Feature Inventory

The site has 45 page entries and four legacy URLs. Keep all public HTML files at the root for GitHub Pages. The menu in `js/core/config.js` includes the public destinations, not admin screens or every detail page.

## League

- Home and coverage: `index.html`, `news.html`, `season-recap.html`, `calendar.html`, `videos.html`.
- Competition: `matches.html`, `game.html`, `standings.html`, `playoffs.html`, `live-match-centre.html`, `projected.html`.
- Separate blue IMST mini-site: `tournament.html`. Data lives in the competition's own folder.

## People and clubs

- Players: `players.html`, `player.html`, `player-card-studio.html`, `player-tiers.html`, `player-vs-player.html`, `free-agents.html`.
- Coaches and captains: `coaches.html`, `coach.html`, `captaincy.html`.
- Teams and moves: `teams.html`, `team.html`, `team-vs-team.html`, `transactions.html`, `trade.html`.

## Statistics and history

- Rankings: `all-time.html`, `advanced-stats.html`, `records.html`.
- History: `lsl-timeline.html`, `awards.html`, `best-all-time-team.html`, `hall-of-fame.html`.

## Community and operations

- Community: `lsl-pulse.html`, `pulse-user.html`, `my-lsl.html`, `live-audio.html`, `voting.html`. Pulse uses `js/features/funFactCard.js` and `js/models/funFacts.js` for its daily fact.
- Information: `signup.html`, `rules.html`, `owners.html`, `unites.html`.
- Tools and fallback: `admin.html`, `score-entry.html`, `404.html`.

## Older bookmarks

`js/core/redirect.js` keeps query parameters. Each HTML file contains its own fallback link.

| Original URL | Current destination |
| --- | --- |
| `forms.html` | `signup.html#forms-list` |
| `matchday.html` | `matches.html` |
| `record-watch.html` | `records.html#record-watch` |
| `season-comparison.html` | `lsl-timeline.html#comparison` |

## Shared Implementation

- Components: `navbar.js`, `footer.js`, `teamCard.js`, `coachCard.js`, `matchCard.js`, `playoffBracket.js`, `standingsTable.js`, `careerTable.js`, `photoCard.js`, `videoCard.js`, `mediaFrame.js` (whole photos and videos, play and pause), `formStrip.js`.
- `js/core/`: `config.js`, `dataLoader.js`, `leagueEngine.js`, `utils.js`, `layout.js` (page shell and PWA registration), `animations.js`, `theme.js`.
- `js/pages/`: one controller per page. `js/models/`: calculations with no page code, such as `playerHistory.js` and `scoreEdits.js`. `js/features/`: pieces shared by several pages. `statBook.js` holds the tabs, filters, shareable links and tie rules used by both `all-time.html` and `records.html`; their common look is in `css/pages/records.css`. Each record is one entry in the `RECORDS` list in `js/pages/records.js`, and each all-time column is one entry in `STATS` in `js/pages/allTime.js`.
- CSS: `css/base/` for shared styles, `css/pages/` for one page or feature each.
- Firebase/Pulse: `js/pulse/`: `firebaseConfig.js`, `firebaseClient.js`, `pulseAccounts.js`, `leagueAdmin.js`, `pulseFirebase.js`, `pulseShared.js`, `pulseNotifications.js`, `pulseUser.js`, `lslPulse.js`, `functions/`, `firestore.rules`.
- PWA: `manifest.json`, `service-worker.js`, registration in `js/core/layout.js`.

## Homepage Hierarchy

The home page starts with championship and registration banners. See `js/pages/home.js` for the current section order. Record Watch is part of Records and Season Comparison is part of Timeline.

The shared LSL design uses open section layouts with thin separators. Keep table/filter boundaries and repeated data items legible, but do not wrap every content section in a card. `tournament.html` remains a separate blue microsite and does not load the LSL shared redesign layer.

## Alert sender

The emergency alert on `admin.html` saves a request in `lslPulse/main/alertRequests`, which `firestore.rules` only allows from the login behind the `goatmt` profile. `scripts/send-alerts.mjs` claims each request, writes the words with `js/models/countdownAlert.js`, sends it once and records the result.

`functions/site/` is a copy of the fun fact and countdown code for the alert sender (`functions/funFactAlerts.js`, used by `scripts/send-alerts.mjs`, which GitHub runs through `.github/workflows/notifications.yml`, started every 5 minutes by `scripts/google-timer.gs`). Never edit it: `node scripts/copy-to-functions.mjs` rebuilds it, and `bump-version.mjs` and the Firebase deploy both run that.
