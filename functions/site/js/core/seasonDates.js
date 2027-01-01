// Copied by scripts/copy-to-functions.mjs. Edit js/core/seasonDates.js instead.
export const EXPECTED_LEAGUE_DATES = [
  { label: "Combine Day Expected", date: "May 24, 2027", isoDate: "2027-05-24", type: "planning" },
  { label: "Get Your Jerseys", date: "Wednesday, June 2, 2027", isoDate: "2027-06-02", type: "planning" },
  { label: "Teams", date: "Wednesday, June 2, 2027", isoDate: "2027-06-02", type: "planning" },
  { label: "First Week", date: "Saturday Morning, June 5, 2027", isoDate: "2027-06-05", type: "planning" },
];

// The Combine has no start time yet, so countdowns run to the start of the day.
export const COMBINE_DAY = EXPECTED_LEAGUE_DATES[0].isoDate;
export const SEASON_START = EXPECTED_LEAGUE_DATES.at(-1).isoDate;
