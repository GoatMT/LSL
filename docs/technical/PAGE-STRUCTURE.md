# Page and Feature Inventory

The active root pages below are current entry points. Pages are grouped by user-facing workflow; some are linked through the shared navigation or profile links rather than the primary nav.

## Core League

`index.html` home; `news.html` news; `lsl-pulse.html` Official and Community feeds side by side, with a fun fact every 15 minutes (`js/features/funFactCard.js`, `js/models/funFacts.js`); `standings.html`; `matches.html`; `matchday.html`; `game.html` individual match; `playoffs.html`; `projected.html`; `season-recap.html`; `advanced-stats.html`; `records.html`; `record-watch.html`; `all-time.html`; `lsl-timeline.html`; `captaincy.html`.

## Players and Staff

`players.html`; `player.html` individual profile; `player-tiers.html`; `player-vs-player.html`; `free-agents.html`; `teams.html`; `team.html` individual team; `team-vs-team.html`; `coaches.html`; `coach.html` individual coach; `awards.html`; `best-all-time-team.html`; `hall-of-fame.html`; `owners.html`.

## Tournament and Media

`tournament.html` IMST; `videos.html` media; tournament data and media are currently stored in year-level `tournament.json` plus shared media folders.

## Operations, Accounts, and Other

`forms.html`; `rules.html` rules in matchday order from `data/shared/rules.json` (each rule's `when` and `who` place it; `css/pages/rules.css`); `transactions.html`; `trade.html`; `signup.html` season sign-up and Combine Day countdown; `admin.html` league tools; `score-entry.html` result entry; `pulse-user.html`; `voting.html`; `404.html`.

## Set aside for deletion

The LSL logo is `Logos/lsl-mark.webp` (menus), `Logos/lsl-mark-large.webp` (pictures) and `Logos/icons/` (browser tab, iPhone, Android, alerts and link previews).

`TObeDELETED/` holds files no page uses: old pages, old code, unused images and one finished script. Nothing on the site loads from it and `.gitignore` keeps it out of uploads. The owner can delete the whole folder.

## Shared Implementation

- Components: `navbar.js`, `footer.js`, `teamCard.js`, `coachCard.js`, `matchCard.js`, `playoffBracket.js`, `standingsTable.js`, `careerTable.js`, `photoCard.js`, `videoCard.js`, `mediaFrame.js` (whole photos and videos, play and pause), `formStrip.js`.
- `js/core/`: `config.js`, `dataLoader.js`, `leagueEngine.js`, `utils.js`, `layout.js` (page shell and PWA registration), `animations.js`, `theme.js`.
- `js/pages/`: one controller per page. `js/models/`: calculations with no page code, such as `playerHistory.js` and `scoreEdits.js`. `js/features/`: pieces shared by several pages. `statBook.js` holds the tabs, filters, shareable links and tie rules used by both `all-time.html` and `records.html`; their common look is in `css/pages/records.css`. Each record is one entry in the `RECORDS` list in `js/pages/records.js`, and each all-time column is one entry in `STATS` in `js/pages/allTime.js`.
- CSS: `css/base/` for shared styles, `css/pages/` for one page or feature each.
- Firebase/Pulse: `js/pulse/`: `firebaseConfig.js`, `firebaseClient.js`, `pulseAccounts.js`, `leagueAdmin.js`, `pulseFirebase.js`, `pulseShared.js`, `pulseNotifications.js`, `pulseUser.js`, `lslPulse.js`, `functions/`, `firestore.rules`.
- PWA: `manifest.json`, `service-worker.js`, registration in `js/core/layout.js`.

## Homepage Hierarchy

The home page leads with the full-width championship banner, then the 2027 sign-up banner with the Combine Day countdown, 2027 Expected Dates, League Leaders, On This Week, Try Lantern Rush, and History. History pairs each recorded Seniors champion with the team that finished at the top of that season's regular-season table. The duplicate hero/logo block and home-only Record Watch carousel are omitted; the dedicated `record-watch.html` page remains the place for that feature.

The shared LSL design uses open section layouts with thin separators. Keep table/filter boundaries and repeated data items legible, but do not wrap every content section in a card. `tournament.html` remains a separate blue microsite and does not load the LSL shared redesign layer.

## Known UX Follow-Up

The Hall of Fame double-scroll report needs browser reproduction at desktop and mobile viewport sizes. Existing HOF layout does not intentionally define its own vertical scroll container; there are other intentionally scrollable tables, menus, and lists site-wide. Identify the actual scrollable ancestors and computed overflow before changing CSS.

The emergency alert on `admin.html` saves a request in `lslPulse/main/alertRequests`, which `firestore.rules` only allows from the login behind the `goatmt` profile. `scripts/send-alerts.mjs` claims each request, writes the words with `js/models/countdownAlert.js`, sends it once and records the result.

`functions/site/` is a copy of the fun fact and countdown code for the alert sender (`functions/funFactAlerts.js`, used by `scripts/send-alerts.mjs`, which GitHub runs through `.github/workflows/notifications.yml`, started every 5 minutes by `scripts/google-timer.gs`). Never edit it: `node scripts/copy-to-functions.mjs` rebuilds it, and `bump-version.mjs` and the Firebase deploy both run that.
