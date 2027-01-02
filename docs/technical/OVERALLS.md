# Overall ratings (OVR)

Code: `js/models/overallRating.js`. Pages get it through `js/core/leagueEngine.js`. Check: `node scripts/checks/validate-overalls.mjs`.

A rating says how well a player has done per game, compared with the same league-wide pool across positions and divisions. It ranges from 0 to 99, with 75 as the comparison baseline. A player needs at least 10 recorded games and more than 0.75 goals per game to receive 90 or higher. It is derived from match data; nobody can set a rating by hand.

## What goes in

| Part | Recorded numbers used |
| --- | --- |
| Scoring | Goals by the player ÷ an average team's goals that season |
| Team defending | Goals let in by the player's team ÷ the same season average, lower is better |
| Win percentage | Recorded wins ÷ completed games (ties and losses remain in the denominator) |
| Championships | Verified season title, credited only to players recorded with games for the champion team that season |

Only games the player was there for count: absences and trade dates are respected, and regular season and playoff games are treated the same.

| All positions and divisions | Scoring | Team defending | Win percentage | Championships |
| --- | --- | --- | --- |
| Everyone | 45% | 20% | 30% | 5% |

## Formula

1. Work out scoring and team defending per game for each player. Goals for and against are normalized by that season's average goals per team. Calculate win percentage as wins ÷ completed games. Championship rate is verified titles ÷ seasons with recorded appearances.
2. `gap = (player - league average) / league spread`, kept between -2.5 and 2.5. Everyone uses one shared league-wide comparison pool.
3. `score = sum(gap × weight) / 100`, using scoring 45%, team defending 20%, win percentage 30%, and championships 5%, then normalize the score once against the same shared pool.
4. `trust = games / (games + 8)`, from every game of the player's career. This pulls short runs toward average.
5. `comparison rating = 75 + 18 × positive score deviation or 9 × negative score deviation`, rounded and clamped from 0 to 99. For players above 0.5 goals per game, the final rating is at least the sample-adjusted scoring mark, capped at 99. Regardless of comparison score, the overall is capped at 89 until the player has both 10 games and more than 0.75 goals per game.

A player who changed division or position uses the same league-wide comparison pool and formula as everyone else. Sustaining more than one goal per game after meeting the 10-game and 0.75-goals-per-game gates raises the scoring mark up to the 99 cap.

## Missing information

- If only some of a team's goals in a game have a scorer, the game counts as that share of a game for scoring.
- A game with a winner but no score counts only for results.
- No games means no rating (`null`). Pages show N/A or "Not rated". Never fill in a number.

## What it replaced

The old rating was 60% goals totals and goals per game, 25% total wins, 10% MVP and Golden Boot awards and 5% games played. Goalkeepers could not pass about 87, Juniors-only players lost 10%, and playoff goals counted only from the second one. The current model uses one comparison pool across all positions and divisions and applies the same four weights to every player.

## Limits

Tackles, passes and saves are not recorded for every game, so defending and results use team-level data for everyone. Players with the same recorded inputs get the same rating, regardless of position or division.
