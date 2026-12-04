import { describe, expect, test } from "bun:test";
import {
  normalizeEspnEvents,
  resolveWebhookPayload,
  type EspnEventRaw,
} from "../../supabase/functions/set-picks/resolver";

const mockEvents: EspnEventRaw[] = [
  {
    id: "401671001",
    shortName: "KC @ BUF",
    competitions: [
      {
        status: { type: { state: "pre", shortDetail: "Sun 4:25 PM" } },
        odds: [{ spread: -3.5, favorite: { id: "2" } }],
        competitors: [
          {
            id: "2",
            homeAway: "home",
            score: "0",
            team: {
              displayName: "Buffalo Bills",
              shortDisplayName: "Bills",
              abbreviation: "BUF",
            },
          },
          {
            id: "12",
            homeAway: "away",
            score: "0",
            team: {
              displayName: "Kansas City Chiefs",
              shortDisplayName: "Chiefs",
              abbreviation: "KC",
            },
          },
        ],
      },
    ],
  },
  {
    id: "401671002",
    shortName: "SF @ PHI",
    competitions: [
      {
        status: { type: { state: "pre", shortDetail: "Sun 1:00 PM" } },
        odds: [{ spread: -2.5, favorite: { id: "21" } }],
        competitors: [
          {
            id: "21",
            homeAway: "home",
            score: "0",
            team: {
              displayName: "Philadelphia Eagles",
              shortDisplayName: "Eagles",
              abbreviation: "PHI",
            },
          },
          {
            id: "25",
            homeAway: "away",
            score: "0",
            team: {
              displayName: "San Francisco 49ers",
              shortDisplayName: "49ers",
              abbreviation: "SF",
            },
          },
        ],
      },
    ],
  },
];

describe("set-picks webhook resolver", () => {
  const matchups = normalizeEspnEvents(mockEvents);

  test("resolves team abbreviations and auto-inverts away team spreads", () => {
    const result = resolveWebhookPayload(
      {
        picks: ["KC", "Eagles", "FAKE"],
        spreads: {
          KC: 4.5, // away team +4.5 -> home BUF -4.5
          PHI: -3, // home team -3 -> home PHI -3
          NOPE: 2.5,
        },
        atsMode: true,
      },
      matchups,
      { picks: {}, spreads: {}, atsMode: false }
    );

    expect(result.nextState).toEqual({
      picks: { "401671001": "12", "401671002": "21" },
      spreads: { "401671001": -4.5, "401671002": -3 },
      atsMode: true,
    });
    expect(result.unmatchedPicks).toEqual(["FAKE"]);
    expect(result.unmatchedSpreads).toEqual(["NOPE"]);
  });

  test("supports merge mode to update a single game without wiping others", () => {
    const result = resolveWebhookPayload(
      {
        picks: ["SF"],
        merge: true,
      },
      matchups,
      {
        picks: { "401671001": "2" },
        spreads: { "401671001": -3.5 },
        atsMode: true,
      }
    );

    expect(result.nextState).toEqual({
      picks: { "401671001": "2", "401671002": "25" },
      spreads: { "401671001": -3.5 },
      atsMode: true,
    });
  });
});
