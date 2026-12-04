export interface EspnCompetitorRaw {
  id?: string;
  homeAway?: string;
  score?: string;
  team?: {
    displayName?: string;
    shortDisplayName?: string;
    abbreviation?: string;
    name?: string;
  };
}

export interface EspnEventRaw {
  id: string;
  shortName?: string;
  date?: string;
  competitions?: Array<{
    competitors?: EspnCompetitorRaw[];
    status?: { type?: { state?: string; shortDetail?: string } };
    odds?: Array<{
      spread?: number;
      favorite?: { id?: string };
      homeTeamOdds?: { favorite?: boolean };
      awayTeamOdds?: { favorite?: boolean };
    }>;
  }>;
}

export interface NormalizedMatchup {
  gameId: string;
  shortName: string;
  state: string;
  statusDetail: string;
  home: {
    id: string;
    abbr: string;
    name: string;
    shortName: string;
    score: number;
    defaultSpread: number;
  };
  away: {
    id: string;
    abbr: string;
    name: string;
    shortName: string;
    score: number;
    defaultSpread: number;
  };
}

export interface WebhookPayload {
  picks?: string[] | Record<string, string | null>;
  spreads?: Record<string, number>;
  atsMode?: boolean;
  merge?: boolean;
}

export interface StoredPickemState {
  picks: Record<string, string | null>;
  spreads: Record<string, number>;
  atsMode: boolean;
}

export interface ResolveResult {
  nextState: StoredPickemState;
  matchedPicks: Array<{ input: string; gameId: string; teamAbbr: string; teamId: string }>;
  unmatchedPicks: string[];
  matchedSpreads: Array<{ input: string; gameId: string; homeSpread: number }>;
  unmatchedSpreads: string[];
}

export function normalizeEspnEvents(events: EspnEventRaw[]): NormalizedMatchup[] {
  return events.map((evt) => {
    const comp = evt.competitions?.[0];
    const competitors = comp?.competitors ?? [];
    const home = competitors.find((c) => c.homeAway === "home") ?? {};
    const away = competitors.find((c) => c.homeAway === "away") ?? {};
    const status = comp?.status?.type ?? {};

    let homeDefaultSpread = 0;
    if (comp?.odds && comp.odds.length > 0) {
      const odds = comp.odds[0];
      const espnSpreadVal = odds.spread || 0;
      const favoredTeamId = odds.favorite?.id;
      if (odds.homeTeamOdds?.favorite) {
        homeDefaultSpread = -Math.abs(espnSpreadVal);
      } else if (odds.awayTeamOdds?.favorite) {
        homeDefaultSpread = Math.abs(espnSpreadVal);
      } else if (favoredTeamId) {
        homeDefaultSpread =
          favoredTeamId === home.id
            ? -Math.abs(espnSpreadVal)
            : Math.abs(espnSpreadVal);
      } else {
        // Fallback: ESPN scoreboard odds[0].spread is signed relative to the home team
        homeDefaultSpread = espnSpreadVal;
      }
    }
    if (Object.is(homeDefaultSpread, -0)) homeDefaultSpread = 0;
    const awayDefaultSpread = homeDefaultSpread === 0 ? 0 : -homeDefaultSpread;

    return {
      gameId: evt.id,
      shortName: evt.shortName || "",
      state: status.state || "pre",
      statusDetail: status.shortDetail || "Scheduled",
      home: {
        id: home.id || `${evt.id}-home`,
        abbr: (home.team?.abbreviation || "HOME").toUpperCase(),
        name: home.team?.displayName || "Home",
        shortName: home.team?.shortDisplayName || home.team?.name || "",
        score: parseInt(home.score || "0", 10),
        defaultSpread: homeDefaultSpread,
      },
      away: {
        id: away.id || `${evt.id}-away`,
        abbr: (away.team?.abbreviation || "AWAY").toUpperCase(),
        name: away.team?.displayName || "Away",
        shortName: away.team?.shortDisplayName || away.team?.name || "",
        score: parseInt(away.score || "0", 10),
        defaultSpread: awayDefaultSpread,
      },
    };
  });
}

function findTeamMatch(
  query: string,
  matchups: NormalizedMatchup[]
): { matchup: NormalizedMatchup; side: "home" | "away" } | null {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;

  for (const matchup of matchups) {
    const homeCandidates = [
      matchup.home.abbr,
      matchup.home.name,
      matchup.home.shortName,
      matchup.home.id,
    ].map((v) => v.toLowerCase());

    if (homeCandidates.includes(normalized)) {
      return { matchup, side: "home" };
    }

    const awayCandidates = [
      matchup.away.abbr,
      matchup.away.name,
      matchup.away.shortName,
      matchup.away.id,
    ].map((v) => v.toLowerCase());

    if (awayCandidates.includes(normalized)) {
      return { matchup, side: "away" };
    }
  }

  return null;
}

/**
 * Resolve an AI agent webhook payload into the canonical Pick'em storage format.
 * - Accepts `picks` as either an array of team abbreviations/names (e.g. ["BUF", "PHI"])
 *   or a raw `{ [gameId]: teamId }` map.
 * - Accepts `spreads` keyed by team abbreviation/name (automatically inverted to homeSpread
 *   if an away team is given) OR keyed directly by ESPN `gameId`.
 * - If `merge: true`, preserves existing picks/spreads for games not mentioned in the payload.
 */
export function resolveWebhookPayload(
  payload: WebhookPayload,
  matchups: NormalizedMatchup[],
  existing: StoredPickemState
): ResolveResult {
  const merge = Boolean(payload.merge);
  const nextPicks: Record<string, string | null> = merge
    ? { ...existing.picks }
    : payload.picks !== undefined
      ? {}
      : { ...existing.picks };

  const nextSpreads: Record<string, number> = merge
    ? { ...existing.spreads }
    : payload.spreads !== undefined
      ? {}
      : { ...existing.spreads };

  const matchedPicks: ResolveResult["matchedPicks"] = [];
  const unmatchedPicks: string[] = [];
  const matchedSpreads: ResolveResult["matchedSpreads"] = [];
  const unmatchedSpreads: string[] = [];

  if (Array.isArray(payload.picks)) {
    for (const entry of payload.picks) {
      if (typeof entry !== "string") continue;
      const match = findTeamMatch(entry, matchups);
      if (!match) {
        unmatchedPicks.push(entry);
        continue;
      }
      const team = match.side === "home" ? match.matchup.home : match.matchup.away;
      nextPicks[match.matchup.gameId] = team.id;
      matchedPicks.push({
        input: entry,
        gameId: match.matchup.gameId,
        teamAbbr: team.abbr,
        teamId: team.id,
      });
    }
  } else if (payload.picks && typeof payload.picks === "object") {
    for (const [gameId, teamVal] of Object.entries(payload.picks)) {
      if (teamVal === null) {
        nextPicks[gameId] = null;
        continue;
      }
      const matchup = matchups.find((m) => m.gameId === gameId);
      if (matchup) {
        const teamMatch = findTeamMatch(teamVal, [matchup]);
        const resolvedTeamId = teamMatch
          ? teamMatch.side === "home"
            ? matchup.home.id
            : matchup.away.id
          : teamVal;
        const resolvedAbbr = teamMatch
          ? teamMatch.side === "home"
            ? matchup.home.abbr
            : matchup.away.abbr
          : teamVal;
        nextPicks[gameId] = resolvedTeamId;
        matchedPicks.push({
          input: `${gameId}:${teamVal}`,
          gameId,
          teamAbbr: resolvedAbbr,
          teamId: resolvedTeamId,
        });
      } else {
        nextPicks[gameId] = teamVal;
      }
    }
  }

  if (payload.spreads && typeof payload.spreads === "object") {
    for (const [key, rawSpread] of Object.entries(payload.spreads)) {
      if (typeof rawSpread !== "number" || Number.isNaN(rawSpread)) {
        unmatchedSpreads.push(key);
        continue;
      }

      const directGame = matchups.find((m) => m.gameId === key);
      if (directGame) {
        const homeSpread = parseFloat(rawSpread.toFixed(1));
        nextSpreads[directGame.gameId] = homeSpread;
        matchedSpreads.push({ input: key, gameId: directGame.gameId, homeSpread });
        continue;
      }

      const teamMatch = findTeamMatch(key, matchups);
      if (!teamMatch) {
        unmatchedSpreads.push(key);
        continue;
      }

      // Convert away-team spread to home-team spread (e.g., KC +3.5 -> home BUF -3.5)
      const homeSpreadRaw = teamMatch.side === "home" ? rawSpread : -rawSpread;
      const homeSpread = Object.is(homeSpreadRaw, -0)
        ? 0
        : parseFloat(homeSpreadRaw.toFixed(1));

      nextSpreads[teamMatch.matchup.gameId] = homeSpread;
      matchedSpreads.push({
        input: key,
        gameId: teamMatch.matchup.gameId,
        homeSpread,
      });
    }
  }

  return {
    nextState: {
      picks: nextPicks,
      spreads: nextSpreads,
      atsMode:
        payload.atsMode !== undefined ? payload.atsMode : existing.atsMode,
    },
    matchedPicks,
    unmatchedPicks,
    matchedSpreads,
    unmatchedSpreads,
  };
}
