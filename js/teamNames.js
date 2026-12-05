const TEAM_CODE_OVERRIDES = {
  "gangat-warriors": "GNG",
};

function normalizeTeamName(name) {
  return String(name || "").trim().toLowerCase();
}

function fallbackTeamCode(name) {
  const words = String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.replace(/[^a-z0-9]/gi, ""))
    .filter(Boolean);
  const letters = words.map((word) => word[0]);
  for (let index = 1; letters.length < 3 && index < Math.max(...words.map((word) => word.length), 0); index += 1) {
    words.forEach((word) => {
      if (letters.length < 3 && word[index]) letters.push(word[index]);
    });
  }
  return letters.join("").slice(0, 3).toUpperCase() || "TBA";
}

export function teamCodeForTeam(team = {}) {
  const override = TEAM_CODE_OVERRIDES[team.id];
  const existing = String(team.shortName || team.abbreviation || team.abbr || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return override || (existing.length === 3 ? existing : fallbackTeamCode(team.name));
}

export function buildTeamCodeMap(seasons = []) {
  const map = new Map();
  seasons.forEach((season) => {
    (Array.isArray(season.teams) ? season.teams : []).forEach((team) => {
      const code = teamCodeForTeam(team);
      if (team.id) map.set(team.id, code);
      if (team.name) map.set(normalizeTeamName(team.name), code);
    });
  });
  return map;
}

export function teamCodeFor(map, teamId, teamName) {
  return map.get(teamId) || map.get(normalizeTeamName(teamName)) || fallbackTeamCode(teamName);
}

export function formatTeamLabel(map, teamId, teamName) {
  const name = String(teamName || "").trim();
  if (!name || /^(team\s+)?tba$/i.test(name)) return "Team TBA";
  return `${name} (${teamCodeFor(map, teamId, name)})`;
}
