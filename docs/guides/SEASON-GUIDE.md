# Running the 2027 season

## Open sign-ups

In `data/shared/forms.json`, find `2027 LSL Registration`. Set its `status` to `Open` and its `url` to your form's address, starting with `https://`. The button on the home page and `signup.html` starts working by itself.

## Enter a score

1. Open `score-entry.html` on your site in Chrome or Edge on a computer.
2. Choose the season, division and game. Use **Add a new game** if it is not listed.
3. Enter the score, scorers and assists, then press **Save result**.
4. The first time, choose the folder on your computer that holds the site.
5. Upload the files it names to GitHub.

Standings, player totals and the playoff bracket use the new result. Champions and awards are still written by hand.

2027 games need teams first. Add them to `data/2027/teams.json` when they are decided.

## Add a trade or signing

Copy an entry in `data/shared/transactions.json` and change its details. `type` decides the tab on `transactions.html`: `Trade` goes under Trades, anything else (such as `Waiver Pickup` or `Signing`) goes under Signings. Add `articleId` with a news story's ID to show **Read story**. This only updates the page; rosters and trade dates are kept in the season's team files.

## Mark a Saturday without games

Add it to a `noGameDays` list at the top level of `data/2027/teams.json` with a `date`, `title` and `note`. The Matches page shows the reason when someone reaches that week.

## Start the season

In `js/core/config.js`, change `defaultSeason` to `"2027"`. Every season page then opens on 2027.

## After changing any CSS or JavaScript

```powershell
node scripts/bump-version.mjs
```
