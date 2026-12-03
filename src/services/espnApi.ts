import type { Game } from "../types/nfl";

export const ESPN_SCOREBOARD_URL =
  "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard";

interface EspnTeam {
  displayName?: string;
  shortDisplayName?: string;
  abbreviation?: string;
  logo?: string;
}

interface EspnCompetitor {
  id?: string;
  homeAway?: string;
  score?: string;
  team?: EspnTeam;
  records?: Array<{ summary?: string }>;
}

interface EspnOdds {
  spread?: number;
  favorite?: { id?: string };
}

interface EspnSituation {
  possession?: string;
  downDistanceText?: string;
  isRedZone?: boolean;
  lastPlay?: { text?: string };
}

interface EspnCompetition {
  competitors?: EspnCompetitor[];
  status?: {
    type?: {
      state?: string;
      shortDetail?: string;
      detail?: string;
    };
  };
  odds?: EspnOdds[];
  broadcasts?: Array<{ names?: string[] }>;
  situation?: EspnSituation;
}

interface EspnEvent {
  id: string;
  date?: string;
  shortName?: string;
  competitions?: EspnCompetition[];
}

interface EspnScoreboardResponse {
  events?: EspnEvent[];
  week?: { number?: number };
  season?: { year?: number };
}

export interface ScoreboardResult {
  games: Game[];
  seasonYear?: number;
  weekNumber?: number;
}

/**
 * Parse raw ESPN scoreboard events into normalized Game objects,
 * preserving the prototype's spread extraction and live situation fields.
 */
export function parseEspnEvents(events: EspnEvent[]): Game[] {
  return events.map((evt) => {
    const comp = evt.competitions && evt.competitions[0];
    const competitors = comp?.competitors || [];
    const home = competitors.find((c) => c.homeAway === "home") || {};
    const away = competitors.find((c) => c.homeAway === "away") || {};
    const status = comp?.status?.type || {};

    let espnSpreadVal = 0;
    let favoredTeamId: string | undefined = undefined;
    if (comp?.odds && comp.odds.length > 0) {
      espnSpreadVal = comp.odds[0].spread || 0;
      favoredTeamId = comp.odds[0].favorite?.id;
    }

    const situation = comp?.situation || null;
    const posTeamId = situation?.possession;

    const homeId = home.id || `${evt.id}-home`;
    const awayId = away.id || `${evt.id}-away`;

    return {
      id: evt.id,
      date: evt.date || "",
      shortName: evt.shortName || "",
      broadcast: comp?.broadcasts?.[0]?.names?.[0] || "TV",
      state: status.state || "pre",
      statusDetail: status.shortDetail || status.detail || "Scheduled",
      isLive: status.state === "in",
      isFinal: status.state === "post",
      home: {
        id: homeId,
        name: home.team?.displayName || "Home",
        shortName: home.team?.shortDisplayName || home.team?.abbreviation || "HOME",
        abbr: home.team?.abbreviation || "HOME",
        logo: home.team?.logo,
        score: parseInt(home.score || "0", 10),
        records: home.records?.[0]?.summary || "",
        isFavored: favoredTeamId === home.id,
        defaultSpread:
          favoredTeamId === home.id ? espnSpreadVal : -espnSpreadVal,
      },
      away: {
        id: awayId,
        name: away.team?.displayName || "Away",
        shortName: away.team?.shortDisplayName || away.team?.abbreviation || "AWAY",
        abbr: away.team?.abbreviation || "AWAY",
        logo: away.team?.logo,
        score: parseInt(away.score || "0", 10),
        records: away.records?.[0]?.summary || "",
        isFavored: favoredTeamId === away.id,
        defaultSpread:
          favoredTeamId === away.id ? espnSpreadVal : -espnSpreadVal,
      },
      situation: situation
        ? {
            possessionTeamId: posTeamId,
            downDistanceText: situation.downDistanceText,
            isRedZone: situation.isRedZone,
            lastPlay: situation.lastPlay?.text,
          }
        : null,
    };
  });
}

/**
 * Fetch the current NFL scoreboard and odds from ESPN's public API.
 */
export async function fetchEspnScoreboard(
  signal?: AbortSignal
): Promise<ScoreboardResult> {
  const res = await fetch(ESPN_SCOREBOARD_URL, { signal });
  if (!res.ok) {
    throw new Error(`ESPN API returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as EspnScoreboardResponse;
  const events = json.events || [];
  return {
    games: parseEspnEvents(events),
    seasonYear: json.season?.year,
    weekNumber: json.week?.number,
  };
}
