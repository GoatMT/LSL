# Redesign Roadmap

## Approval Gate

This roadmap follows the project owner's mandatory phase-by-phase authorization. Phase 1 and Phase 2 are complete. Work only on an explicitly approved phase. At the end of every phase, stop and ask for explicit approval before starting the next one. A bug fix request does not grant permission to begin another phase.

## Phase 1: Audit and Planning (Complete)

Inspect pages, modules, data, design, hosting, Firebase, PWA, and reported issues. Produce `AGENTS.md` plus project overview, design proposal, page inventory, migration plan, and roadmap. Do not redesign or migrate data. Report findings and ask: “Phase 1 is complete. Would you like me to proceed to Phase 2?”

## Phase 2: Design System and Core Architecture (Complete)

Consolidated logo-derived colors, typography tokens, interaction states, shared surfaces, responsive touch-target foundations, and reduced-motion-aware motion. Preserved Inter-Madrasah colors. Updated documentation and cache version. Remaining work: browser QA across representative pages and page-specific restyling in later phases.

## Phase 3: Data Architecture Migration (Complete)

Separated 2024-2026 into Seniors, Juniors, and IMST folders with ten standard JSON files each; moved global data and shared season metadata/media under `data/shared/`; preserved the IMST nested payload and 2027 layout/projections; updated active loaders and paths; archived original source JSON; and passed source/target parity plus runtime loader validation.

## Phase 4: Shared Components and Navigation (Complete)

Improved shared search to index pages, players, coaches, teams, matches, tournament information, and record topics; added keyboard navigation and accessible combobox/listbox state; strengthened mobile and More-menu state; added accessible roving keyboard behavior for tablists; gave the Hall of Fame photo viewer focus trapping and focus return; simplified the shared footer shoutout and labeled partner links; aligned shared PWA/browser theme colors; updated the 404 landmark labels; and bumped shared asset/service-worker versions for automatic update pickup. The offline experience remains the service worker's existing detailed, self-contained offline page. Automated checks passed; visual browser QA was not available in this phase environment.

## Phase 5: Homepage (Complete)

Reworked the homepage dashboard while preserving the 2026 EM Haulers championship banner, the verified 2027 expected dates, Lantern Rush feature, and league history. Added the actual current-year/last-completed-season score ticker, a default 2026 Seniors top-10 leaderboard with season/division/team/stage filters, a keyboard-operable Record Watch carousel from verified 2026 match highs, and a dedicated On This Day panel with an honest empty state. Reduced initial homepage data loading to 2024-2026 league records and only the data files used by these features; added a visible loading/error state, responsive homepage-only styling, reduced-motion-aware entrance, and the new home assets to the service-worker cache. Runtime data checks confirmed 82 Seniors players appeared in 2026, the leaders and five Record Watch slides derive from the normalized loader, and November 8 correctly has no On This Day match. Automated checks passed; visual browser QA was unavailable because this environment denied local HTTP server binding.

## Phase 6: Players, Profiles, and Statistics (Complete)

Audited the player leaderboard, individual profile, comparison, all-time, and advanced-statistics surfaces while preserving their existing career timeline, Player Style, top-10/show-more, filters, comparison verdict, and documented OVR formulas. Corrected the player leaderboard to show Rank, Name, Team, Position, Seasons, GP, Goals, and only the selected additional metric; fixed its descending leaderboard order and matching labels. Verified player pages continue to load through the normalized 2024-2027 data loader. Updated the shared standings renderer so 2025 bye rows (including the President Trophy row) receive the green row treatment and 2026 Leeward Lions receive the same highlight anywhere shared standings render, including standings, playoffs, and recaps. Kept the President Trophy badge gold and the Semifinal bye badge green. Automated checks passed: 81 JavaScript syntax checks, standings-render assertions, and the runtime competition-data validator. Visual browser QA remains unavailable because local HTTP server binding is denied in this environment.

## Phase 7: Teams, Matches, and Playoffs (Complete)

Audited the team directory and profiles, match schedule and individual game page, Matchday status/schedule/results, team-vs-team view, season recap, official brackets, and projected playoff renderer while preserving existing page workflows and season-specific format rules. Added one schedule-derived regular-season label (`Week N - Game N`) across match cards, individual games, Matchday, team schedules, and global search. Numbering follows kickoff order within each division/week and no longer relies on a fixed four-game ID rollover; match media text references normalize punctuation so labels still link to the correct game. Hardened bracket rendering for both array and single-object round `matches` payloads found in 2025 Juniors and 2026 Seniors, made projected brackets accept either shape, and display `N/R` with an accessible score-not-recorded label where only a winner is known. Improved the official-bracket fallback to recognize generic/numbered quarterfinals, semifinals, Grand Finals, and third-place matches. Matchday schedule-change detection now reads string or array notes and surfaces the specific note. Bumped the service-worker cache for automatic asset pickup. Checks passed: 73 module syntax checks plus service worker, all 6 historical division brackets rendered with 11 total rounds, game numbering validated across 22 division-weeks, and the 2024-2027 runtime competition-data validator. Visual browser QA remains unavailable because local HTTP server binding is denied in this environment.

## Phase 8: IMST (Complete)

Hardened tournament pages for object- or array-shaped playoff rounds, included playoff results in the tournament schedule, derived match winners from recorded results, and displayed an accessible `N/R` score where scores are absent. Kept IMST data separate from LSL statistics, preserved its blue/red presentation, corrected media MIME types and load-failure messaging, and made the year selector recover cleanly from a failed load. Corrected the 2024 archive so it reports that the tournament had not started rather than inheriting the 2025 champion. Updated the homepage to put 2027 Expected Dates first, show Goals/Goalies/Rookies (without Assists), and remove the score ticker, Extremely Important News, and Crazy Stats & Records; the removed news feed is no longer fetched by the homepage. Bumped shared CSS and service-worker versions for normal update pickup. Checks passed: homepage leader/render assertions, actual 2024-2026 IMST page-render harness, IMST payload-shape checks, JavaScript syntax checks, and the 2024-2027 runtime competition-data validator. Visual browser QA remains unavailable because this environment denies local HTTP server binding.

## Phase 9: 11v11 Team Builder (Core Complete; Account Sync Approval Needed)

Added the season-specific 11v11 Team Builder to shared navigation, using real 2024-2026 roster/player stats and the current LSL OVR engine. It supports Seniors/Juniors/all divisions, five tactical formations, player search/position/sort filters, lineup assignment/removal, local saved builds, load/delete, and side-by-side lineup comparisons. Saves are local to the browser/device. The Firebase audit found no real Firebase Authentication for personal saves; Pulse PIN records are client-side and Firestore rules are permissive. No auth, database, or security changes were made. Secure cross-device account saves need separate approval before implementation.

Applied the requested gray-first, gold-emphasis, black/charcoal-depth, green-last visual hierarchy through shared tokens and non-IMST component states. IMST retains its existing blue/red palette, and explicit team/championship colors remain intact. Updated the PWA theme, service-worker cache, and page stylesheet/script query versions so pages pick up the shared theme and navigation without a hard refresh.

Follow-up palette approval: green is now the primary action and selected-state color, gray is used for secondary controls and neutral surfaces, and gold remains the tertiary accent. IMST remains blue. Shared primary, secondary, selected, and open states are scoped away from IMST.

Checks: real 2024-2026 player-pool/formation validation, JS syntax, service-worker shell, existing homepage/IMST/competition checks, shared CSS scoping, and stale asset-version scan. Visual browser QA remains limited in this environment.

## Phase 10: Remaining Pages and Features (Complete)

Completed a final shared-system pass across the active non-IMST pages, focusing on the remaining community and operations surfaces. LSL Pulse now uses gray/charcoal surfaces, gold primary actions, green selected controls, restrained positive-reaction states, neutral user-post cards, and responsive post actions instead of the isolated blue styling. Trade history, news selection/links, and form states now follow the same surface and interaction hierarchy. Existing content, data, workflows, and league-specific standings/championship colors were preserved; all new global styling remains scoped away from IMST.

Rotated active root-page asset query versions and the service-worker cache so clients pick up the shared design without a hard refresh. A follow-up palette adjustment promoted LSL green as the shared secondary/action color and restored the 2027 Expected Dates section to a green field with gold date tiles. The homepage's missing Expected Dates stylesheet is now linked and precached, restoring its card grid and season archive layout; IMST remains unchanged. Checks passed: all 42 root pages load the current design layer, IMST metadata remains blue, CSS scoping assertions, existing homepage/IMST/competition/Team Builder validators, and JavaScript syntax checks. Visual browser QA remains for Phase 11 because this environment cannot bind a local HTTP preview server.

## Phase 11: Full QA and Polish (In Progress)

Added `scripts/validate-site-assets.mjs` for filesystem-based auditing of every root page, reachable stylesheet/module, local media URL in data, and service-worker app-shell entry. It currently passes for all 46 root pages, 437 local file references, and 221 media references. All 14 site validators pass, including the strict 2024-2027 runtime data validator, homepage leaders, Team Builder, IMST page/rendering, Live Match Centre, projections, Player Card Studio, Starting 7, LSL Unites, palette, audio, and the new team-label validator. `node --check` passes for all 110 JavaScript modules/scripts. Media probes from the previous audit passed for all 119 video files and all 110 PNG/JPEG/WebP images; two WebP files report malformed EXIF metadata but decode successfully.

Replaced the subtle token-only refresh with a dedicated `css/site-redesign.css` layer loaded last across all 45 LSL pages. The color system now has one set of semantic LSL roles for canvas, panels, cards, controls, green primary states, gold accent, borders, and feedback; compatibility tokens point to those roles. Desktop navigation spans the full header with evenly stretched items, while responsive menus and page actions retain full-width tap targets. Teams, All Time, and Records filters now use consistent responsive grids and the established site font. Team mentions on those pages render `Full Team Name (ABC)` from verified team records, including the legacy Gangat Warriors code. IMST keeps its blue system and team/championship colors remain intact. Updated stylesheet URLs on all 46 root pages, browser/PWA chrome, manifest, offline fallback, and the app shell; bumped to cache v161 for normal reload updates. Contrast, responsive, IMST isolation, and real-team label assertions are included. Live screenshot QA remains unverified because browser access is unavailable in this session.

Updated the LOK Live Audio dock so it is not mounted on mobile, its iframe is unloaded when the viewport changes to mobile, and the bottom spacing class is cleared. The desktop dock remains available; the embed does not request autoplay. Added a runtime validator for mobile-to-desktop-to-mobile transitions and cache-version assertions in affected validators. `Flemingdon Live` remains in the shared More menu. These changes pass the focused audio validator.

Remaining: live HTTP/browser checks for page controls, profiles, brackets, filters, account flows, mobile layouts, keyboard/accessibility behavior, reduced-motion rendering, service-worker/offline transitions, actual playback, and console/network errors. Browser access is unavailable for this session and local loopback requests are denied, so those checks have not been performed. Do not mark Phase 11 complete until browser verification is available.

## Phase 12: 2027 Player Projections (Feature Complete; Browser QA Pending)

Rebuilt the active 2027 projection surface around 2024-2026 verified Seniors records and added it to shared navigation. The searchable table includes all 82 2026 Seniors roster players, position, age range where derivable, 2026 roster-based GP and player-linked goals, projected 2027 GP/goals/W-T-L, goalie GAA, and a clearly identified prior-club retention scenario. 2027 team finishes, fixtures, playoffs, and Juniors forecasts remain pending because official 2027 team/schedule inputs and a 2026 Juniors player dataset are absent.

Disclosed the assumptions and source gaps: the 2027 schedule baseline is the 2026 median of seven regular-season games per Seniors team; GP is a roster/absence availability proxy, not a confirmed lineup; goals use player-ID-linked scorer records only; team result rates use the 2026 club; and role-specific age curves are hypothetical assumptions using recorded birth year/month. The model reports unassigned scoreboard goals and scorer events without stable player IDs separately, leaves unknown ages unadjusted, and never assigns missing goals to players. Added responsive search/role/sort controls, reduced-motion-aware entrance styling, focused automated checks, and bumped the service-worker cache.

Checks passed: 82 player scenarios, 8 goalkeepers, 2026 10 unattributed scoreboard goals, distinct 2024/2025 player-ID gaps, November-birthday age handling, no fabricated Juniors projections, JavaScript syntax, existing site asset/data/home/Team Builder/IMST validators. Live browser and visual QA remain unavailable in this environment; Phase 11 remains in progress.

## Phase 13: Player Profiles and Card Studio (Feature Complete; Browser QA Pending)

Refined individual player profiles into clearer At a glance, Season Stats, Matchups, and History & Awards views while preserving the existing Player Style and career timeline. The overview now shows role-appropriate summary stats, seasons/honors, and a latest recorded club label. Keeper-only profiles emphasize goalie games, GAA, clean sheets, and win rate; field players show games, goals, goals/game, and wins. Next-match/scoring logs are grouped with season stats, and the passport, IMST history, and deeper career notes are grouped under History & Awards.

Added the linked LSL Player Card Studio as a shared-navigation page and from each profile. It offers searchable selection across 190 unique players from 2024-2026, uses the centralized OVR calculation and recorded awards/player notes, shows the latest recorded club/jersey, supports available profile photos with initials when absent, and exports a shareable PNG/link. 2027 projections are excluded from career facts; missing keeper statistics are shown as not recorded. Studio season lookups are built once and OVR is calculated only for the selected player to keep initial rendering responsive. Added reduced-motion-aware styling and refreshed the service-worker shell/cache so normal reloads can update the assets.

Checks passed: 43-page/asset audit, 2024-2027 competition runtime validation, Player Card Studio data/OVR/keeper/source/nav/cache assertions, projections, Team Builder, homepage leaders, and IMST checks; changed JavaScript parses. Live browser interaction/visual QA remains pending because this environment has not allowed a local HTTP preview or browser-control session. Phase 11 remains in progress.

## Phase 14: Team Starting 7 Graphic Generator (Feature Complete; Browser QA Pending)

Added a Starting 7 tab on every individual team profile. The renderer accepts only a season-matching lineup explicitly marked confirmed, with a dated source, one of the supported formations, exactly seven distinct roster members, and a unique valid slot for each. Confirmed lineups render a responsive formation graphic with available roster photos, initials fallback, verified jersey numbers or “NO #”, an accessible text roster, PNG download, and share-link action. Download/share controls stay disabled until image loading and graphic drawing complete.

No confirmed Starting 7 records exist in the current 24 team records. Those team pages therefore show an explicit empty state and never infer a lineup from the published roster. Documented the data contract in docs/starting-seven-confirmation.md; no team data was fabricated or changed. Added responsive/reduced-motion styles and refreshed the service-worker cache and team-profile assets for normal reload updates.

Checks passed: focused confirmed/invalid lineup validation, current team-data audit, JavaScript syntax, site assets, runtime competition data, projections, Team Builder, homepage leaders, and IMST checks. Live browser/visual QA remains unavailable because browser control was stopped by the URL-safety check and local loopback access is restricted. Phase 11 remains in progress.

## Phase 15: LSL Unites Community and Sponsor Directory (Feature Complete; Browser QA Pending)

Added LSL Unites to shared navigation as a dedicated directory page. The page separates the one league partner explicitly listed in the existing LSL footer, Lantern of Knowledge Academy, from the historical sponsor archive. Current site records contain no standalone sponsor names or sponsor seasons, so those are not fabricated; the page clearly reports that gap. A searchable season/division archive presents all official team identities loaded from 2024-2026 data without claiming that teams are sponsors. Team profiles, local logos, accessible filters, compact responsive layouts, and reduced-motion styling are included.

Added data/shared/partners.json as the source for verified partner/sponsor listings. Updated the PWA app shell and cache for normal reload updates. Focused validation covers the partner source, empty sponsor register, historical team records/logo paths, navigation, filtering, responsiveness, and cache wiring. Browser visual QA remains pending; Phase 11 remains in progress.

## Phase 16: LSL Live Match Centre (Feature Complete; Firebase Setup and Browser QA Pending)

Added a shared-navigation Live Match Centre for 104 source-backed 2024-2026 regular-season and playoff fixtures. It separates live, upcoming, completed, and delayed/postponed/cancelled views; shows source scores and links to match pages; supports season/division/stage filters; and displays real-time score/status/event overlays plus a latest update feed when Firestore is connected. The published 2027 planning dates and projections are not treated as fixtures. Past matches without a score/status remain unreported, not silently marked cancelled or upcoming.

Added an admin publishing form using Firebase email/password sign-in and a server-verified `lslMatchAdmin` custom claim. A Cloud Function validates status/score/event payloads and writes updates using the Admin SDK. Firestore rules expose the live overlay collection for public reads and deny browser writes. Static season JSON is not changed by live updates. Added administrator setup/deployment instructions; no Firebase deployment, email/password provider configuration, or admin claim assignment was performed in this workspace.

Checks passed: 104 fixtures and unique live-document keys, completed/live/cancelled status resolution, score/event validation, admin-claim checks, read-only Firestore rule assertions, focused page/cache checks, site asset scan, competition runtime data, projections, team tools, Starting 7, Player Card Studio, homepage leaders, and IMST checks. Live Firebase credentials/permissions and browser visual QA remain pending; Phase 11 remains in progress.

## Phase 1 Risks and Open Items

- No Git worktree was detectable in the canonical folder during this audit, so change history and preexisting uncommitted work are unavailable here.
- Exact logo color sampling and complete data-reference validation remain for subsequent work; Phase 1 recorded a count baseline and did not modify JSON.
- The Hall of Fame two-scroll issue has not been reproduced in a live browser. Capture browser dimensions, document/body scroll metrics, and ancestor overflow before choosing a fix.
- Account-backed team-builder storage/security requirements need a focused Firebase audit before Phase 9.
