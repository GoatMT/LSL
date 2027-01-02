// Copied by scripts/copy-to-functions.mjs. Edit js/core/dataLoader.js instead.
import { DATA_FILES, SITE } from "./config.js";
import { slugify } from "./utils.js";

let playerAliasCache;
const DATA_CACHE_VERSION = "20270102-mvp2024";
const DATA_CACHE_TTL_MS = 10 * 60_000;
const DATA_FETCH_TIMEOUT_MS = 8_000;
const jsonCache = new Map();
const jsonRequests = new Map();
const seasonCache = new Map();
const seasonRequests = new Map();
const allSeasonsCache = new Map();
const allSeasonsRequests = new Map();

function selectDataFiles(dataFiles = DATA_FILES) {
  const requested = new Set(Array.isArray(dataFiles) ? dataFiles : DATA_FILES);
  return DATA_FILES.filter((key) => requested.has(key));
}

function sessionCacheKey(path) {
  return `lsl-data:${DATA_CACHE_VERSION}:${path}`;
}

function readSessionJSON(path) {
  try {
    if (typeof sessionStorage === "undefined") return { found: false, value: null };
    const raw = sessionStorage.getItem(sessionCacheKey(path));
    if (!raw) return { found: false, value: null };
    const cached = JSON.parse(raw);
    if (!cached || Date.now() - Number(cached.savedAt) > DATA_CACHE_TTL_MS) {
      sessionStorage.removeItem(sessionCacheKey(path));
      return { found: false, value: null };
    }
    return { found: true, value: cached.value };
  } catch {
    return { found: false, value: null };
  }
}

function writeSessionJSON(path, value) {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(sessionCacheKey(path), JSON.stringify({ savedAt: Date.now(), value }));
  } catch {
    // Session storage can be unavailable or full; memory caching still works.
  }
}

// Some source files store a one-item list as a bare string or object (and an
// empty list as null). Pages always expect arrays, so shape them once here.
function toList(value) {
  if (Array.isArray(value)) return value;
  return value === null || value === undefined || value === "" ? [] : [value];
}

function listFields(record, keys) {
  if (!record || typeof record !== "object") return record;
  const next = { ...record };
  keys.forEach((key) => {
    if (key in next) next[key] = toList(next[key]);
  });
  return next;
}

const SHARED_FILE_SHAPES = {
  "rules.json": (data) => ({
    ...data,
    sections: toList(data.sections).map((section) => listFields(section, ["body"])),
  }),
  "transactions.json": (data) => ({
    ...data,
    transactions: toList(data.transactions).map((transaction) => {
      const next = listFields(transaction, ["teams", "impact"]);
      if (next.teams) next.teams = next.teams.map((side) => listFields(side, ["receives"]));
      return next;
    }),
  }),
  "news-articles.json": (data) => ({
    ...data,
    articles: toList(data.articles).map((article) => listFields(article, ["body", "playerProfiles", "related", "tradeStats"])),
  }),
};

function shapeSharedFile(path, data) {
  const shape = SHARED_FILE_SHAPES[String(path).split("?")[0].split("/").pop()];
  return shape && data && typeof data === "object" ? shape(data) : data;
}

async function fetchJSON(path, optional = true) {
  if (jsonCache.has(path)) return jsonCache.get(path);

  const sessionValue = readSessionJSON(path);
  if (sessionValue.found) {
    jsonCache.set(path, sessionValue.value);
    return sessionValue.value;
  }

  if (jsonRequests.has(path)) return jsonRequests.get(path);

  const request = (async () => {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), DATA_FETCH_TIMEOUT_MS) : null;
    try {
      const response = await fetch(path, { cache: "no-store", signal: controller?.signal });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const value = await response.json();
      jsonCache.set(path, value);
      writeSessionJSON(path, value);
      return value;
    } catch (error) {
      if (!optional) throw error;
      console.warn(`Could not load ${path}`, error);
      return null;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  })();

  jsonRequests.set(path, request);
  try {
    return await request;
  } finally {
    jsonRequests.delete(path);
  }
}

// For the alert sender, which keeps running between sends and needs fresh scores.
export function clearDataCache() {
  [jsonCache, seasonCache, allSeasonsCache].forEach((cache) => cache.clear());
  playerAliasCache = undefined;
  try {
    Object.keys(sessionStorage).filter((key) => key.startsWith("lsl-data:")).forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // No session storage here, so nothing is saved in it.
  }
}

export async function loadJSON(path, fallback = null) {
  const data = await fetchJSON(path, true);
  return shapeSharedFile(path, data) ?? fallback;
}

async function loadPlayerAliases() {
  if (!playerAliasCache) {
    playerAliasCache = fetchJSON(`${SITE.dataPath}/shared/player-aliases.json`, true).then((data) => data || {});
  }
  return playerAliasCache;
}

// Display spelling is independent of legacy IDs, file paths and old profile links.
function displayName(name) {
  return typeof name === "string" ? name
    .replace(/Ajmal Shakkari/gi, "Ajmal Chakkari")
    .replace(/Marwan Ahmad\b/gi, "Marwan Ahmed")
    .replace(/Umer Memon F\.C\.?/gi, "Umer Memon FC")
    .replace(/Idrees Nawabi/gi, "Idris Nawabi")
    .replace(/Mussadiq Khan/gi, "Musaddiq Khan") : name;
}

function canonicalPlayerId(id, aliases = {}) {
  return aliases[id] || id;
}

function normalizeRosterId(player, aliases = {}) {
  return canonicalPlayerId(player.id || slugify(player.name || "Unnamed Player"), aliases);
}

function canonicalizePlayerEvent(event, aliases = {}) {
  if (!event || typeof event !== "object") return event;
  const id = event.playerId || (event.player ? slugify(event.player) : "");
  return { ...event, ...(id ? { playerId: canonicalPlayerId(id, aliases) } : {}),
    ...(event.name ? { name: displayName(event.name) } : {}),
    ...(event.player ? { player: displayName(event.player) } : {}) };
}

function canonicalizeMatch(match, aliases = {}) {
  if (!match || typeof match !== "object") return match;
  const next = { ...match, homeTeamName: displayName(match.homeTeamName), awayTeamName: displayName(match.awayTeamName) };
  const hasSourceField = (key) => Object.prototype.hasOwnProperty.call(match, key) && match[key] != null;
  next.dataAvailability = {
    ...(match.dataAvailability || {}),
    score: match.homeScore != null && match.awayScore != null && match.homeScore !== "" && match.awayScore !== "" && Number.isFinite(Number(match.homeScore)) && Number.isFinite(Number(match.awayScore)),
    scorers: hasSourceField("scorers") || hasSourceField("goalscorers"),
    assists: hasSourceField("assists"),
    shots: hasSourceField("shots"),
    matchSheet: Boolean(match.matchSheet || match.matchSheetUrl || match.sheetImage || match.sheetUrl),
  };
  next.notes = toList(next.notes ?? next.note).map(displayName);
  ["scorers", "assists", "shots", "stars"].forEach((key) => {
    next[key] = toList(next[key]).map((event) => canonicalizePlayerEvent(event, aliases));
  });
  next.absences = toList(next.absences).map((absence) => {
    if (typeof absence === "string") return aliases[absence] || aliases[slugify(absence)] || absence;
    return canonicalizePlayerEvent(absence, aliases);
  });
  if (next.playerOfMatchId) next.playerOfMatchId = canonicalPlayerId(next.playerOfMatchId, aliases);
  return next;
}

function canonicalizeRoster(teams, aliases = {}) {
  return (teams || []).map((team) => ({
    ...team,
    name: displayName(team.name),
    roster: (team.roster || []).map((player) => ({
      ...player,
      name: displayName(player.name),
      id: normalizeRosterId(player, aliases),
    })),
  }));
}

function normalizeList(value) {
  return Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
}

function normalizePlayoffRound(round) {
  const safeRound = round && typeof round === "object" ? round : {};
  return {
    ...safeRound,
    matches: normalizeList(safeRound.matches).map(match => ({
      ...match,
      homeTeamName: displayName(match.homeTeamName),
      awayTeamName: displayName(match.awayTeamName),
      note: displayName(match.note),
    })),
  };
}

function normalizePlayoffs(playoffs) {
  if (!playoffs || typeof playoffs !== "object") return { rounds: [] };

  return {
    ...playoffs,
    ...(Array.isArray(playoffs.rounds) ? { rounds: playoffs.rounds.map(normalizePlayoffRound) } : {}),
    ...(Array.isArray(playoffs.divisions)
      ? {
          divisions: playoffs.divisions.map((division) => ({
            ...division,
            champion: displayName(division.champion),
            ...(Array.isArray(division?.rounds) ? { rounds: division.rounds.map(normalizePlayoffRound) } : {}),
          })),
        }
      : {}),
  };
}

function normalizeRosterPlayer(player, team, year, aliases = {}) {
  const name = player.name || "Unnamed Player";
  const id = normalizeRosterId(player, aliases);
  return {
    id,
    name,
    teamId: team.id,
    teamName: team.name,
    division: team.division,
    jersey: player.jersey || "",
    position: player.position || "Field",
    birthYear: Number(player.birthYear) > 0 ? Number(player.birthYear) : "",
    birthMonth: Number(player.birthMonth) > 0 ? Number(player.birthMonth) : "",
    photo: player.photo || "",
    previousTeamId: player.previousTeamId || "",
    previousTeamName: player.previousTeamName || "",
    tradeEffectiveDate: player.tradeEffectiveDate || "",
    tradeNote: player.tradeNote || "",
    leadershipRole: player.leadershipRole || "",
    season: String(year),
    achievements: [...toList(player.achievements), ...(player.tradeNote ? [player.tradeNote] : [])],
  };
}

function mergePlayers(teams, playerPayload, year, aliases = {}) {
  const map = new Map();
  teams.forEach((team) => {
    (team.roster || []).forEach((player) => {
      const normalized = normalizeRosterPlayer(player, team, year, aliases);
      map.set(normalized.id, normalized);
    });
  });

  (playerPayload?.players || []).forEach((player) => {
    const playerId = canonicalPlayerId(player.id || slugify(player.name || "Unnamed Player"), aliases);
    const existing = map.get(playerId) || {};
    map.set(playerId, {
      ...existing,
      ...player,
      name: displayName(player.name || existing.name),
      id: playerId,
      season: String(year),
      teamId: player.teamId || existing.teamId || "",
      teamName: existing.teamName || player.teamName || "",
      division: player.division || existing.division || "Seniors",
      achievements: [...toList(existing.achievements), ...toList(player.achievements)],
    });
  });

  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

async function loadLegacySeasonData(seasonKey, requestedFiles) {
  const entries = await Promise.all(
    requestedFiles.map(async (key) => [key, await fetchJSON(`${SITE.dataPath}/${seasonKey}/${key}.json`, true)])
  );
  const files = Object.fromEntries(entries);
  const aliases = await loadPlayerAliases();
  const teams = canonicalizeRoster(files.teams?.teams || [], aliases);
  return {
    year: seasonKey,
    event: files.teams?.event || {},
    noGameDays: normalizeList(files.teams?.noGameDays),
    teams,
    players: mergePlayers(teams, files.players, seasonKey, aliases),
    coaches: normalizeList(files.coaches?.coaches),
    matches: (files.matches?.matches || []).map((match) => canonicalizeMatch(match, aliases)),
    standingsMeta: files.standings || {},
    playoffs: normalizePlayoffs(files.playoffs),
    awards: files.awards || { awards: [] },
    tournament: files.tournament || null,
    photos: files.photos?.photos || [],
    videos: files.videos?.videos || [],
  };
}

async function loadScopedSeasonData(seasonKey, requestedFiles) {
  const competitionSlugs = ["seniors", "juniors", "inter-madrasah-soccer-tournament"];
  const [competitionEntries, seasonMeta, sharedPhotos, sharedVideos] = await Promise.all([
    Promise.all(competitionSlugs.map(async (competition) => {
      const entries = await Promise.all(
        requestedFiles.map(async (key) => [key, await fetchJSON(`${SITE.dataPath}/${seasonKey}/${competition}/${key}.json`, true)])
      );
      return [competition, Object.fromEntries(entries)];
    })),
    fetchJSON(`${SITE.dataPath}/shared/seasons/${seasonKey}/season-meta.json`, true),
    requestedFiles.includes("photos") ? fetchJSON(`${SITE.dataPath}/shared/seasons/${seasonKey}/photos.json`, true) : null,
    requestedFiles.includes("videos") ? fetchJSON(`${SITE.dataPath}/shared/seasons/${seasonKey}/videos.json`, true) : null,
  ]);
  const filesByCompetition = Object.fromEntries(competitionEntries);
  const leagueFiles = [filesByCompetition.seniors || {}, filesByCompetition.juniors || {}];
  const aliases = await loadPlayerAliases();
  const teams = canonicalizeRoster(leagueFiles.flatMap((files) => normalizeList(files.teams?.teams)), aliases);
  const players = leagueFiles.flatMap((files) => normalizeList(files.players?.players));
  const coaches = leagueFiles.flatMap((files) => normalizeList(files.coaches?.coaches));
  const matches = leagueFiles.flatMap((files) => normalizeList(files.matches?.matches));
  const awards = leagueFiles.flatMap((files) => normalizeList(files.awards?.awards));
  const photoRows = leagueFiles.flatMap((files) => normalizeList(files.photos?.photos));
  const videoRows = leagueFiles.flatMap((files) => normalizeList(files.videos?.videos));
  const divisionPlayoffs = leagueFiles
    .map((files) => files.playoffs)
    .filter((playoffs) => playoffs && ((playoffs.rounds || []).length || playoffs.champion));
  const playoffData = divisionPlayoffs.length > 1
    ? { season: seasonKey, divisions: divisionPlayoffs }
    : divisionPlayoffs[0] || { season: seasonKey, rounds: [] };
  const standingsDivisions = leagueFiles.flatMap((files) => normalizeList(files.standings?.divisions));
  const imst = filesByCompetition["inter-madrasah-soccer-tournament"] || {};

  return {
    year: seasonKey,
    event: seasonMeta?.event || {},
    noGameDays: normalizeList(seasonMeta?.noGameDays),
    teams,
    players: mergePlayers(teams, { players }, seasonKey, aliases),
    coaches: coaches.map((coach) => ({ ...coach, teamName: displayName(coach.teamName) })),
    matches: matches.map((match) => canonicalizeMatch(match, aliases)),
    standingsMeta: {
      season: seasonKey,
      source: seasonMeta?.standings?.source || "",
      notes: normalizeList(seasonMeta?.standings?.notes),
      divisions: standingsDivisions,
    },
    playoffs: normalizePlayoffs(playoffData),
    awards: { season: seasonKey, awards: awards.map((award) => ({
      ...award, winner: displayName(award.winner), sourceNote: displayName(award.sourceNote),
      ...(award.playerId ? { playerId: canonicalPlayerId(award.playerId, aliases) } : {}),
    })) },
    tournament: imst.tournament || null,
    photos: [...photoRows, ...normalizeList(sharedPhotos?.photos)],
    videos: [...videoRows, ...normalizeList(sharedVideos?.videos)],
  };
}

export async function loadSeasonData(year, dataFiles = DATA_FILES) {
  const seasonKey = String(year);
  const requestedFiles = selectDataFiles(dataFiles);
  const cacheKey = `${seasonKey}|${requestedFiles.join(",")}`;
  if (seasonCache.has(cacheKey)) return seasonCache.get(cacheKey);
  if (seasonRequests.has(cacheKey)) return seasonRequests.get(cacheKey);

  const request = (Number(seasonKey) >= 2024 && Number(seasonKey) <= 2026
    ? loadScopedSeasonData(seasonKey, requestedFiles)
    : loadLegacySeasonData(seasonKey, requestedFiles)
  ).then((seasonData) => {
    seasonCache.set(cacheKey, seasonData);
    return seasonData;
  });

  seasonRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    seasonRequests.delete(cacheKey);
  }
}

export async function loadAllSeasons(seasons = SITE.seasons, dataFiles = DATA_FILES) {
  const requestedFiles = selectDataFiles(dataFiles);
  const seasonKey = `${seasons.map(String).sort().join(",")}|${requestedFiles.join(",")}`;
  if (allSeasonsCache.has(seasonKey)) return allSeasonsCache.get(seasonKey);
  if (allSeasonsRequests.has(seasonKey)) return allSeasonsRequests.get(seasonKey);

  const request = Promise.all(seasons.map((season) => loadSeasonData(season, requestedFiles)))
    .then((data) => {
      const sorted = data.sort((a, b) => Number(a.year) - Number(b.year));
      allSeasonsCache.set(seasonKey, sorted);
      return sorted;
    });

  allSeasonsRequests.set(seasonKey, request);
  try {
    return await request;
  } finally {
    allSeasonsRequests.delete(seasonKey);
  }
}

