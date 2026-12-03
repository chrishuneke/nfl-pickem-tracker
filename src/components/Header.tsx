import { Check, RefreshCw } from "lucide-react";

interface HeaderProps {
  seasonYear?: number;
  weekNumber?: number;
  isAutoSaved: boolean;
  atsMode: boolean;
  isRefreshing: boolean;
  onToggleAtsMode: () => void;
  onOpenTransferModal: () => void;
  onRefresh: () => void;
}

export function Header({
  seasonYear,
  weekNumber,
  isAutoSaved,
  atsMode,
  isRefreshing,
  onToggleAtsMode,
  onOpenTransferModal,
  onRefresh,
}: HeaderProps) {
  const seasonLabel = seasonYear ? `${seasonYear} Season` : "2026 Season";

  return (
    <header className="bg-slate-900/90 backdrop-blur border border-slate-800 rounded-xl p-4 shadow-lg flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xl font-black tracking-tight text-emerald-400">
            GRIDIRON PICK&apos;EM
          </span>
          <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono uppercase">
            {seasonLabel}
            {weekNumber ? ` • Wk ${weekNumber}` : ""}
          </span>
        </div>
        <p className="text-xs text-slate-400 mt-0.5">
          Real-time scores &amp; point spread cover tracker • Auto-refreshes
          every 25s
        </p>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {isAutoSaved && (
          <span className="inline-flex items-center gap-1 text-xs bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-full animate-pulse-subtle">
            <Check className="w-3.5 h-3.5" />
            Auto-Saved
          </span>
        )}

        <button
          type="button"
          onClick={onToggleAtsMode}
          className={`text-xs px-3 py-1.5 rounded-lg border font-semibold transition cursor-pointer ${
            atsMode
              ? "bg-indigo-600 border-indigo-500 text-white shadow"
              : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
          }`}
        >
          {atsMode ? "Mode: Against The Spread (ATS)" : "Mode: Straight Up"}
        </button>

        <button
          type="button"
          onClick={onOpenTransferModal}
          className="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg font-medium transition cursor-pointer"
        >
          Backup / Transfer
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="text-xs bg-slate-800 hover:bg-slate-700 disabled:opacity-60 border border-slate-700 text-slate-300 p-1.5 rounded-lg transition cursor-pointer"
          title="Refresh from ESPN"
          aria-label="Refresh from ESPN"
        >
          <RefreshCw
            className={`w-4 h-4 ${isRefreshing ? "animate-spin text-emerald-400" : ""}`}
          />
        </button>
      </div>
    </header>
  );
}
