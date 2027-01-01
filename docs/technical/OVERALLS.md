# Overall ratings (OVR)

Code: `js/models/overallRating.js`. Pages get it through `js/core/leagueEngine.js`. Check: `node scripts/checks/validate-overalls.mjs`.

A rating says how well a player has done per game, compared with players in the same position and division. 70 is average, 45 the lowest and 99 the highest. It is a derived number. Nothing in the data files stores a rating, and nobody can set one by hand.

## What goes in

| Part | Recorded numbers used |
| --- | --- |
| Scoring | Goals by the player ÷ an average team's goals that season and division |
| Team defending | Goals let in by the player's team ÷ the same average, lower is better |
| Results | Win 1, tie 0.5, loss 0 |

Only games the player was there for count: absences and trade dates are respected, and regular season and playoff games are treated the same.

| Position | Scoring | Team defending | Results |
| --- | --- | --- | --- |
| Attacker | 75 | 5 | 20 |
| Midfielder | 50 | 25 | 25 |
| Defender | 20 | 50 | 30 |
| Goalkeeper | 0 | 70 | 30 |
| Not recorded ("Field") | 55 | 20 | 25 |

## Formula

1. Work out each part per game for each player, division and position.
2. `gap = (player - group average) / group spread`, kept between -2.5 and 2.5. A group is one position in one division. Its spread is mixed with the whole division's spread as if 10 extra players had it, so small groups stay steady.
3. `group score = sum(gap × weight) / 100`, and the spread of these scores is measured for each position (`scale`).
4. `trust = games / (games + 8)`, from every game of the player's career. This pulls short runs toward average.
5. `rating = 70 + 15 × sum(gap × trust × weight) / 100 / scale`, rounded and kept between 45 and 99.

A player who changed division or position is judged in each group, weighted by games. When one season says only "Field" and another season has a real position, the real position is used for both.

## Missing information

- If only some of a team's goals in a game have a scorer, the game counts as that share of a game for scoring.
- A game with a winner but no score counts only for results.
- No games means no rating (`null`). Pages show N/A or "Not rated". Never fill in a number.

## What it replaced

The old rating was 60% goals totals and goals per game, 25% total wins, 10% MVP and Golden Boot awards and 5% games played. Goalkeepers could not pass about 87, Juniors-only players lost 10%, and playoff goals counted only from the second one. Averages by position were 85 for attackers, 66 for defenders and 58 for players with no recorded position. Now every position and division averages about 70.

## Limits

Tackles, passes and saves are not recorded for every game, so defending and results are shared by the whole team. Teammates in the same position with the same games and goals get the same rating.
