import { RotateCcw } from "lucide-react";
import type { Game, PickOutcome, SpreadsMap, TeamInfo } from "../types/nfl";
import {
  evaluateGamePickOutcome,
  formatSpread,
  getActiveSpreads,
} from "../utils/evaluation";

interface GameCardProps {
  game: Game;
  pickedTeamId: string | null | undefined;
  customSpreads: SpreadsMap;
  atsMode: boolean;
  isEditingSpread: boolean;
  onSelectPick: (gameId: string, teamId: string) => void;
  onStartEditingSpread: (gameId: string) => void;
  onStopEditingSpread: () => void;
  onAdjustSpread: (gameId: string, delta: number, defaultHomeSpread: number) => void;
  onResetSpread: (gameId: string) => void;
}

function getCardStyling(outcome: PickOutcome): {
  borderClass: string;
  badge: JSX.Element | null;
} {
  switch (outcome) {
    case "won":
      return {
        borderClass:
          "border-emerald-500 ring-1 ring-emerald-500/50 bg-emerald-950/10",
        badge: (
          <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded font-bold">
            COVERED (WON)
          </span>
        ),
      };
    case "push":
      return {
        borderClass: "border-amber-500 ring-1 ring-amber-500/50",
        badge: (
          <span className="text-[10px] bg-amber-500/20 text-amber-400 border border-amber-500/40 px-2 py-0.5 rounded font-bold">
            PUSH
          </span>
        ),
      };
    case "lost":
      return {
        borderClass: "border-rose-500 ring-1 ring-rose-500/50 bg-rose-950/10",
        badge: (
          <span className="text-[10px] bg-rose-500/20 text-rose-400 border border-rose-500/40 px-2 py-0.5 rounded font-bold">
            LOST
          </span>
        ),
      };
    case "covering":
      return {
        borderClass: "border-emerald-400 ring-1 ring-emerald-400/50",
        badge: (
          <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400 px-2 py-0.5 rounded font-bold animate-pulse">
            COVERING
          </span>
        ),
      };
    case "tied_ats":
      return {
        borderClass: "border-amber-400",
        badge: (
          <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-bold">
            TIED ATS
          </span>
        ),
      };
    case "losing":
      return {
        borderClass: "border-rose-400 ring-1 ring-rose-400/50",
        badge: (
          <span className="text-[10px] bg-rose-500/20 text-rose-300 border border-rose-400 px-2 py-0.5 rounded font-bold animate-pulse">
            LOSING
          </span>
        ),
      };
    case "locked":
      return {
        borderClass: "border-indigo-500/50",
        badge: (
          <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 px-2 py-0.5 rounded font-bold">
            PICK LOCKED
          </span>
        ),
      };
    default:
      return { borderClass: "border-slate-800", badge: null };
  }
}

interface TeamRowProps {
  team: TeamInfo;
  isPicked: boolean;
  activeSpread: number;
  atsMode: boolean;
  onSelect: () => void;
}

function TeamRow({
  team,
  isPicked,
  activeSpread,
  atsMode,
  onSelect,
}: TeamRowProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`p-2.5 rounded-lg border cursor-pointer flex items-center justify-between transition select-none ${
        isPicked
          ? "bg-indigo-950/50 border-indigo-500 ring-1 ring-indigo-500 text-white"
          : "bg-slate-800/40 hover:bg-slate-800/80 border-slate-700/60 text-slate-200"
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {team.logo ? (
          <img
            src={team.logo}
            alt={team.name}
            className="w-6 h-6 object-contain flex-shrink-0"
          />
        ) : (
          <div className="w-6 h-6 rounded bg-slate-700 flex items-center justify-center font-bold text-[10px] flex-shrink-0">
            {team.abbr}
          </div>
        )}

        <div className="truncate">
          <span className="font-semibold text-sm truncate block">
            {team.name}
          </span>
          <span className="text-[10px] text-slate-400 block font-mono">
            {team.records}
          </span>
        </div>

        {atsMode && (
          <span className="text-[11px] font-mono font-bold bg-slate-800 border border-slate-700 px-1.5 py-0.5 rounded text-indigo-300 flex-shrink-0">
            {formatSpread(activeSpread)}
          </span>
        )}
      </div>

      <div className="text-right pl-2 flex-shrink-0">
        <span className="text-xl font-mono font-bold text-slate-100">
          {team.score}
        </span>
        {isPicked && atsMode && (
          <span className="text-[10px] font-mono text-slate-400 block">
            ATS: {(team.score + activeSpread).toFixed(1)}
          </span>
        )}
      </div>
    </div>
  );
}

export function GameCard({
  game,
  pickedTeamId,
  customSpreads,
  atsMode,
  isEditingSpread,
  onSelectPick,
  onStartEditingSpread,
  onStopEditingSpread,
  onAdjustSpread,
  onResetSpread,
}: GameCardProps) {
  const isPicked = Boolean(pickedTeamId);
  const isHomePick = pickedTeamId === game.home.id;
  const isAwayPick = pickedTeamId === game.away.id;

  const { homeSpread, awaySpread, isCustom } = getActiveSpreads(
    game,
    customSpreads
  );

  const outcome = evaluateGamePickOutcome(
    game,
    pickedTeamId,
    customSpreads,
    atsMode
  );
  const { borderClass, badge } = getCardStyling(outcome);

  return (
    <article
      className={`bg-slate-900 rounded-xl border p-4 shadow flex flex-col justify-between transition-all duration-150 ${borderClass}`}
    >
      <div>
        {/* Matchup Header */}
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-xs text-slate-400 gap-2">
          <div className="flex items-center gap-1.5 font-medium min-w-0">
            {game.isLive && (
              <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-ping flex-shrink-0" />
            )}
            <span
              className={`truncate ${
                game.isLive
                  ? "text-red-400 font-bold"
                  : "text-slate-300 font-medium"
              }`}
            >
              {game.statusDetail}
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {badge}
            <span className="text-[10px] font-mono bg-slate-800 px-1.5 py-0.5 rounded text-slate-400">
              {game.broadcast}
            </span>
          </div>
        </div>

        {/* Team Rows */}
        <div className="space-y-2">
          <TeamRow
            team={game.away}
            isPicked={isAwayPick}
            activeSpread={awaySpread}
            atsMode={atsMode}
            onSelect={() => onSelectPick(game.id, game.away.id)}
          />
          <TeamRow
            team={game.home}
            isPicked={isHomePick}
            activeSpread={homeSpread}
            atsMode={atsMode}
            onSelect={() => onSelectPick(game.id, game.home.id)}
          />
        </div>

        {/* Live Situation (Possession, Down & Distance, RedZone) */}
        {game.situation && game.isLive && (
          <div className="mt-2.5 pt-2 border-t border-slate-800/60 flex items-center justify-between text-[11px] gap-2">
            <div className="flex items-center gap-1.5 text-slate-300 min-w-0">
              {game.situation.possessionTeamId && (
                <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1 rounded text-[10px] font-bold flex-shrink-0">
                  🏈 BALL
                </span>
              )}
              <span className="truncate">
                {game.situation.downDistanceText || "In play"}
              </span>
            </div>
            {game.situation.isRedZone && (
              <span className="bg-rose-500/20 text-rose-400 border border-rose-500/40 px-1.5 py-0.5 rounded font-black text-[10px] animate-pulse flex-shrink-0">
                RED ZONE
              </span>
            )}
          </div>
        )}
      </div>

      {/* Card Footer: Spread Editor Toggle */}
      <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
        {isEditingSpread ? (
          <div className="flex items-center gap-1.5 w-full justify-between bg-slate-950 p-1.5 rounded-lg border border-slate-700">
            <span className="text-[10px] text-slate-400">
              Home Line ({game.home.abbr}):
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onAdjustSpread(game.id, -0.5, game.home.defaultSpread)
                }
                className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 rounded text-slate-200 font-mono text-xs cursor-pointer"
              >
                -0.5
              </button>
              <span className="font-mono font-bold text-indigo-300 text-xs px-1">
                {formatSpread(homeSpread)}
              </span>
              <button
                type="button"
                onClick={() =>
                  onAdjustSpread(game.id, 0.5, game.home.defaultSpread)
                }
                className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 rounded text-slate-200 font-mono text-xs cursor-pointer"
              >
                +0.5
              </button>
            </div>
            <div className="flex items-center gap-1">
              {isCustom && (
                <button
                  type="button"
                  onClick={() => onResetSpread(game.id)}
                  className="p-1 text-slate-400 hover:text-slate-200 bg-slate-800 hover:bg-slate-700 rounded cursor-pointer"
                  title="Reset to ESPN line"
                  aria-label="Reset to ESPN line"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={onStopEditingSpread}
                className="text-[10px] bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-0.5 rounded font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full">
            <span className="text-[10px] text-slate-500">
              {isPicked ? "Click team to unselect" : "Click team row to pick"}
            </span>
            <button
              type="button"
              onClick={() => onStartEditingSpread(game.id)}
              className="text-[11px] text-slate-400 hover:text-slate-200 underline font-mono cursor-pointer"
            >
              Edit Line ({formatSpread(homeSpread)}
              {isCustom ? "*" : ""})
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
