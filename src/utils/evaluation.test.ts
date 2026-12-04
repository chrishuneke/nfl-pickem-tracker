import { describe, expect, test } from "bun:test";
import { parseEspnEvents } from "../services/espnApi";
import type { Game } from "../types/nfl";
import {
  evaluateGamePickOutcome,
  evaluateRecord,
  filterGames,
  formatSpread,
  getActiveSpreads,
  getFilterCounts,
} from "./evaluation";

const sampleGames: Game[] = [
  {
    id: "g1",
    date: "2026-12-03T18:00Z",
    shortName: "KC @ BUF",
    broadcast: "CBS",
    state: "post",
    statusDetail: "Final",
    isLive: false,
    isFinal: true,
    home: {
      id: "buf",
      name: "Buffalo Bills",
      shortName: "Bills",
      abbr: "BUF",
      score: 24,
      records: "9-3",
      isFavored: true,
      defaultSpread: -3.5,
    },
    away: {
      id: "kc",
      name: "Kansas City Chiefs",
      shortName: "Chiefs",
      abbr: "KC",
      score: 21,
      records: "10-2",
      isFavored: false,
      defaultSpread: 3.5,
    },
    situation: null,
  },
  {
    id: "g2",
    date: "2026-12-03T21:25Z",
    shortName: "SF @ PHI",
    broadcast: "FOX",
    state: "in",
    statusDetail: "Q3 4:12",
    isLive: true,
    isFinal: false,
    home: {
      id: "phi",
      name: "Philadelphia Eagles",
      shortName: "Eagles",
      abbr: "PHI",
      score: 17,
      records: "8-4",
      isFavored: true,
      defaultSpread: -2.5,
    },
    away: {
      id: "sf",
      name: "San Francisco 49ers",
      shortName: "49ers",
      abbr: "SF",
      score: 14,
      records: "7-5",
      isFavored: false,
      defaultSpread: 2.5,
    },
    situation: {
      possessionTeamId: "phi",
      downDistanceText: "2nd & 6 at SF 18",
      isRedZone: true,
    },
  },
  {
    id: "g3",
    date: "2026-12-04T01:15Z",
    shortName: "DAL @ DET",
    broadcast: "NBC",
    state: "pre",
    statusDetail: "Sun 8:20 PM",
    isLive: false,
    isFinal: false,
    home: {
      id: "det",
      name: "Detroit Lions",
      shortName: "Lions",
      abbr: "DET",
      score: 0,
      records: "10-2",
      isFavored: true,
      defaultSpread: -6.5,
    },
    away: {
      id: "dal",
      name: "Dallas Cowboys",
      shortName: "Cowboys",
      abbr: "DAL",
      score: 0,
      records: "6-6",
      isFavored: false,
      defaultSpread: 6.5,
    },
    situation: null,
  },
];

describe("ATS & Pick'em evaluation", () => {
  test("evaluates 5-part record against the spread (ATS)", () => {
    const picks = { g1: "kc", g2: "phi", g3: "det" };
    // g1: KC 21 + 3.5 = 24.5 > 24 -> won
    // g2: PHI 17 - 2.5 = 14.5 > 14 -> winning
    // g3: pre -> unplayed
    const record = evaluateRecord(sampleGames, picks, {}, true);
    expect(record).toEqual({
      won: 1,
      loss: 0,
      winning: 1,
      losing: 0,
      unplayed: 1,
    });
  });

  test("honors custom home spread overrides", () => {
    const picks = { g1: "buf", g2: "sf" };
    // Override g1 home spread to -2.5 (BUF 24 - 2.5 = 21.5 > 21 -> won)
    // Override g2 home spread to -4.5 (SF +4.5 -> 14 + 4.5 = 18.5 > 17 -> winning)
    const customSpreads = { g1: -2.5, g2: -4.5 };
    const record = evaluateRecord(sampleGames, picks, customSpreads, true);
    expect(record).toEqual({
      won: 1,
      loss: 0,
      winning: 1,
      losing: 0,
      unplayed: 0,
    });
  });

  test("evaluates straight up mode ignoring spreads", () => {
    const picks = { g1: "kc", g2: "phi" };
    // Straight up: KC 21 < 24 -> loss; PHI 17 > 14 -> winning
    const record = evaluateRecord(sampleGames, picks, {}, false);
    expect(record).toEqual({
      won: 0,
      loss: 1,
      winning: 1,
      losing: 0,
      unplayed: 0,
    });
  });

  test("detects ATS push on final game", () => {
    // BUF 24 - 3 = 21 === KC 21 -> push
    const outcome = evaluateGamePickOutcome(
      sampleGames[0],
      "buf",
      { g1: -3 },
      true
    );
    expect(outcome).toBe("push");
  });

  test("formats spreads without negative zero", () => {
    expect(formatSpread(-0)).toBe("0");
    expect(formatSpread(3.5)).toBe("+3.5");
    expect(formatSpread(-2.5)).toBe("-2.5");
  });

  test("resolves active spreads from defaults or overrides", () => {
    expect(getActiveSpreads(sampleGames[0], {})).toEqual({
      homeSpread: -3.5,
      awaySpread: 3.5,
      isCustom: false,
    });
    expect(getActiveSpreads(sampleGames[0], { g1: 1.5 })).toEqual({
      homeSpread: 1.5,
      awaySpread: -1.5,
      isCustom: true,
    });
  });

  test("parses ESPN scoreboard events cleanly", () => {
    const parsed = parseEspnEvents([
      {
        id: "401671001",
        date: "2026-12-03T18:00Z",
        shortName: "KC @ BUF",
        competitions: [
          {
            broadcasts: [{ names: ["CBS"] }],
            status: { type: { state: "in", shortDetail: "Q2 2:00" } },
            odds: [{ spread: -3.5, favorite: { id: "2" } }],
            competitors: [
              {
                id: "2",
                homeAway: "home",
                score: "14",
                team: {
                  displayName: "Buffalo Bills",
                  shortDisplayName: "Bills",
                  abbreviation: "BUF",
                },
                records: [{ summary: "9-3" }],
              },
              {
                id: "12",
                homeAway: "away",
                score: "10",
                team: {
                  displayName: "Kansas City Chiefs",
                  shortDisplayName: "Chiefs",
                  abbreviation: "KC",
                },
                records: [{ summary: "10-2" }],
              },
            ],
            situation: {
              possession: "2",
              downDistanceText: "1st & 10 at KC 15",
              isRedZone: true,
            },
          },
        ],
      },
    ]);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].home.defaultSpread).toBe(-3.5);
    expect(parsed[0].away.defaultSpread).toBe(3.5);
    expect(parsed[0].isLive).toBe(true);
    expect(parsed[0].situation?.isRedZone).toBe(true);
  });

  test("handles live ESPN odds without favorite.id (home spread direct, away negated)", () => {
    const parsed = parseEspnEvents([
      {
        id: "401873096",
        shortName: "KC @ LAR",
        competitions: [
          {
            status: { type: { state: "pre", shortDetail: "12/3 - 8:15 PM EST" } },
            odds: [{ spread: 1.5 }],
            competitors: [
              { id: "14", homeAway: "home", score: "0", team: { abbreviation: "LAR" } },
              { id: "12", homeAway: "away", score: "0", team: { abbreviation: "KC" } },
            ],
          },
        ],
      },
    ]);

    expect(parsed[0].home.defaultSpread).toBe(1.5);
    expect(parsed[0].away.defaultSpread).toBe(-1.5);
    expect(parsed[0].away.isFavored).toBe(true);
    expect(parsed[0].home.isFavored).toBe(false);
  });

  test("uses homeTeamOdds.favorite and awayTeamOdds.favorite when present", () => {
    const parsed = parseEspnEvents([
      {
        id: "401873098",
        shortName: "DET @ ATL",
        competitions: [
          {
            status: { type: { state: "pre", shortDetail: "12/6 - 1:00 PM EST" } },
            odds: [
              {
                spread: -5.5,
                homeTeamOdds: { favorite: false },
                awayTeamOdds: { favorite: true },
              },
            ],
            competitors: [
              { id: "1", homeAway: "home", score: "0", team: { abbreviation: "ATL" } },
              { id: "8", homeAway: "away", score: "0", team: { abbreviation: "DET" } },
            ],
          },
        ],
      },
    ]);

    expect(parsed[0].home.defaultSpread).toBe(5.5);
    expect(parsed[0].away.defaultSpread).toBe(-5.5);
    expect(parsed[0].away.isFavored).toBe(true);
    expect(parsed[0].home.isFavored).toBe(false);
  });

  test("computes filter counts and filters games accurately", () => {
    const picks = { g1: "buf", g2: "phi" };
    // g1: BUF 24 - 3.5 = 20.5 < 21 -> lost
    // g2: PHI 17 - 2.5 = 14.5 > 14 -> covering (live)
    // g3: unpicked, pre
    const counts = getFilterCounts(sampleGames, picks, {}, true);
    expect(counts).toEqual({
      all: 3,
      live: 1,
      won_winning: 1,
      loss_losing: 1,
      my_picks: 2,
    });

    expect(filterGames(sampleGames, "live", picks, {}, true).map((g) => g.id)).toEqual(["g2"]);
    expect(filterGames(sampleGames, "won_winning", picks, {}, true).map((g) => g.id)).toEqual(["g2"]);
    expect(filterGames(sampleGames, "loss_losing", picks, {}, true).map((g) => g.id)).toEqual(["g1"]);
    expect(filterGames(sampleGames, "my_picks", picks, {}, true).map((g) => g.id)).toEqual(["g1", "g2"]);
  });
});
