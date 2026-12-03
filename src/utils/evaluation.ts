import type {
  FilterCounts,
  Game,
  GameFilter,
  PickOutcome,
  PicksMap,
  RecordEvaluation,
  SpreadsMap,
} from "../types/nfl";

/**
 * Resolve the active spread for a game's home and away teams,
 * honoring user-defined spread overrides (stored relative to the home team).
 */
export function getActiveSpreads(
  game: Game,
  customSpreads: SpreadsMap
): { homeSpread: number; awaySpread: number; isCustom: boolean } {
  const hasCustom = customSpreads[game.id] !== undefined;
  const homeSpread = hasCustom
    ? customSpreads[game.id]
    : game.home.defaultSpread;
  const awaySpread = homeSpread === 0 ? 0 : -homeSpread;

  return { homeSpread, awaySpread, isCustom: hasCustom };
}

/**
 * Format a numeric point spread for display (e.g. "+3.5", "-2.5", "0").
 */
export function formatSpread(spread: number): string {
  const normalized = Object.is(spread, -0) ? 0 : spread;
  return normalized > 0 ? `+${normalized}` : `${normalized}`;
}

/**
 * Evaluate the 5-part weekly performance record:
 * Won - Loss - Winning - Losing - Unplayed
 */
export function evaluateRecord(
  games: Game[],
  picks: PicksMap,
  customSpreads: SpreadsMap,
  atsMode: boolean
): RecordEvaluation {
  let won = 0;
  let loss = 0;
  let winning = 0;
  let losing = 0;
  let unplayed = 0;

  games.forEach((game) => {
    const pickedId = picks[game.id];
    if (!pickedId) return;

    if (game.state === "pre") {
      unplayed++;
      return;
    }

    const isHomePick = pickedId === game.home.id;
    const pickedTeam = isHomePick ? game.home : game.away;
    const oppTeam = isHomePick ? game.away : game.home;

    const activeSpread =
      customSpreads[game.id] !== undefined
        ? isHomePick
          ? customSpreads[game.id]
          : -customSpreads[game.id]
        : pickedTeam.defaultSpread;

    const effectivePickedScore = atsMode
      ? pickedTeam.score + activeSpread
      : pickedTeam.score;
    const isCovering = effectivePickedScore > oppTeam.score;

    if (game.isFinal) {
      if (isCovering) won++;
      else loss++;
    } else if (game.isLive) {
      if (isCovering) winning++;
      else losing++;
    }
  });

  return { won, loss, winning, losing, unplayed };
}

/**
 * Determine the visual pick outcome for a single matchup card.
 */
export function evaluateGamePickOutcome(
  game: Game,
  pickedTeamId: string | null | undefined,
  customSpreads: SpreadsMap,
  atsMode: boolean
): PickOutcome {
  if (!pickedTeamId) return "none";

  const isHomePick = pickedTeamId === game.home.id;
  const isAwayPick = pickedTeamId === game.away.id;
  if (!isHomePick && !isAwayPick) return "none";

  const pickedTeam = isHomePick ? game.home : game.away;
  const oppTeam = isHomePick ? game.away : game.home;

  const { homeSpread, awaySpread } = getActiveSpreads(game, customSpreads);
  const pickSpread = isHomePick ? homeSpread : awaySpread;
  const effectiveScore = atsMode
    ? pickedTeam.score + pickSpread
    : pickedTeam.score;

  const isCovering = effectiveScore > oppTeam.score;
  const isPushed = effectiveScore === oppTeam.score;

  if (game.isFinal) {
    if (isCovering) return "won";
    if (isPushed) return "push";
    return "lost";
  }

  if (game.isLive) {
    if (isCovering) return "covering";
    if (isPushed) return "tied_ats";
    return "losing";
  }

  return "locked";
}

/**
 * Check whether a game matches the selected filter tab.
 */
export function matchesGameFilter(
  game: Game,
  filter: GameFilter,
  picks: PicksMap,
  customSpreads: SpreadsMap,
  atsMode: boolean
): boolean {
  if (filter === "all") return true;
  if (filter === "live") return game.isLive;

  const pickedId = picks[game.id];
  if (filter === "my_picks") return Boolean(pickedId);

  const outcome = evaluateGamePickOutcome(game, pickedId, customSpreads, atsMode);
  if (filter === "won_winning") {
    return outcome === "won" || outcome === "covering";
  }
  if (filter === "loss_losing") {
    return outcome === "lost" || outcome === "losing";
  }

  return true;
}

/**
 * Filter a list of games by the active filter tab.
 */
export function filterGames(
  games: Game[],
  filter: GameFilter,
  picks: PicksMap,
  customSpreads: SpreadsMap,
  atsMode: boolean
): Game[] {
  if (filter === "all") return games;
  return games.filter((game) =>
    matchesGameFilter(game, filter, picks, customSpreads, atsMode)
  );
}

/**
 * Compute live counts for each filter tab.
 */
export function getFilterCounts(
  games: Game[],
  picks: PicksMap,
  customSpreads: SpreadsMap,
  atsMode: boolean
): FilterCounts {
  const counts: FilterCounts = {
    all: games.length,
    live: 0,
    won_winning: 0,
    loss_losing: 0,
    my_picks: 0,
  };

  games.forEach((game) => {
    if (game.isLive) counts.live++;

    const pickedId = picks[game.id];
    if (!pickedId) return;

    counts.my_picks++;
    const outcome = evaluateGamePickOutcome(game, pickedId, customSpreads, atsMode);
    if (outcome === "won" || outcome === "covering") {
      counts.won_winning++;
    } else if (outcome === "lost" || outcome === "losing") {
      counts.loss_losing++;
    }
  });

  return counts;
}
