import type { FilterCounts, GameFilter } from "../types/nfl";

interface GameFilterBarProps {
  activeFilter: GameFilter;
  counts: FilterCounts;
  onSelectFilter: (filter: GameFilter) => void;
}

const FILTER_TABS: Array<{ id: GameFilter; label: string }> = [
  { id: "all", label: "All Games" },
  { id: "live", label: "Live Now" },
  { id: "won_winning", label: "Won / Winning" },
  { id: "loss_losing", label: "Loss / Losing" },
  { id: "my_picks", label: "My Picks" },
];

export function GameFilterBar({
  activeFilter,
  counts,
  onSelectFilter,
}: GameFilterBarProps) {
  return (
    <nav
      aria-label="Filter matchups"
      className="bg-slate-900/90 border border-slate-800 rounded-2xl sm:rounded-full p-1.5 shadow flex items-center gap-1 overflow-x-auto"
    >
      {FILTER_TABS.map((tab) => {
        const isActive = activeFilter === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectFilter(tab.id)}
            aria-pressed={isActive}
            className={`whitespace-nowrap px-4 py-1.5 rounded-full text-xs sm:text-sm transition cursor-pointer ${
              isActive
                ? "bg-slate-100 text-slate-950 font-bold shadow-sm"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 font-semibold"
            }`}
          >
            {tab.label} ({counts[tab.id]})
          </button>
        );
      })}
    </nav>
  );
}
