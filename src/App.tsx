import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GameCard } from "./components/GameCard";
import { GameFilterBar } from "./components/GameFilterBar";
import { Header } from "./components/Header";
import { RecordSummary } from "./components/RecordSummary";
import { TransferModal } from "./components/TransferModal";
import { fetchEspnScoreboard } from "./services/espnApi";
import type {
  Game,
  GameFilter,
  PickemStorageData,
  PicksMap,
  SpreadsMap,
} from "./types/nfl";
import {
  evaluateRecord,
  filterGames,
  getFilterCounts,
} from "./utils/evaluation";
import { loadStorage, saveStorage } from "./utils/storage";

const REFRESH_INTERVAL_MS = 25000;

export default function App() {
  const [games, setGames] = useState<Game[]>([]);
  const [seasonYear, setSeasonYear] = useState<number | undefined>(undefined);
  const [weekNumber, setWeekNumber] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);
  const [isAutoSaved, setIsAutoSaved] = useState(false);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferPayload, setTransferPayload] = useState("");
  const [importError, setImportError] = useState("");

  // Persistent App State
  const savedConfig = useMemo(() => loadStorage(), []);
  const [picks, setPicks] = useState<PicksMap>(savedConfig.picks || {});
  const [customSpreads, setCustomSpreads] = useState<SpreadsMap>(
    savedConfig.spreads || {}
  );
  const [atsMode, setAtsMode] = useState<boolean>(
    savedConfig.atsMode !== undefined ? savedConfig.atsMode : true
  );
  const [editingSpreadGameId, setEditingSpreadGameId] = useState<string | null>(
    null
  );
  const [activeFilter, setActiveFilter] = useState<GameFilter>("all");

  // Skip showing the "Auto-Saved" pill on initial mount
  const isFirstRender = useRef(true);

  useEffect(() => {
    saveStorage({ picks, spreads: customSpreads, atsMode });
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    setIsAutoSaved(true);
    const timer = setTimeout(() => setIsAutoSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [picks, customSpreads, atsMode]);

  const fetchESPNData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const result = await fetchEspnScoreboard();
      setGames(result.games);
      if (result.seasonYear) setSeasonYear(result.seasonYear);
      if (result.weekNumber) setWeekNumber(result.weekNumber);
      setFetchError(null);
      setLastRefreshed(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch (err) {
      console.error("ESPN Fetch error:", err);
      setFetchError("Unable to sync with ESPN right now. Retrying automatically.");
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchESPNData();
    const interval = setInterval(() => {
      void fetchESPNData();
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetchESPNData]);

  // Evaluation Logic: Won, Loss, Winning, Losing, Unplayed
  const evaluation = useMemo(
    () => evaluateRecord(games, picks, customSpreads, atsMode),
    [games, picks, customSpreads, atsMode]
  );

  const filterCounts = useMemo(
    () => getFilterCounts(games, picks, customSpreads, atsMode),
    [games, picks, customSpreads, atsMode]
  );

  const filteredGames = useMemo(
    () => filterGames(games, activeFilter, picks, customSpreads, atsMode),
    [games, activeFilter, picks, customSpreads, atsMode]
  );

  const handleSelectPick = (gameId: string, teamId: string) => {
    setPicks((prev) => ({
      ...prev,
      [gameId]: prev[gameId] === teamId ? null : teamId,
    }));
  };

  const handleAdjustSpread = (
    gameId: string,
    delta: number,
    defaultHomeSpread: number
  ) => {
    setCustomSpreads((prev) => {
      const current =
        prev[gameId] !== undefined ? prev[gameId] : defaultHomeSpread;
      return { ...prev, [gameId]: parseFloat((current + delta).toFixed(1)) };
    });
  };

  const handleResetSpread = (gameId: string) => {
    setCustomSpreads((prev) => {
      const next = { ...prev };
      delete next[gameId];
      return next;
    });
  };

  const openTransferModal = () => {
    setTransferPayload(
      JSON.stringify({ picks, spreads: customSpreads, atsMode }, null, 2)
    );
    setImportError("");
    setTransferModalOpen(true);
  };

  const applyImport = () => {
    try {
      const parsed = JSON.parse(transferPayload) as Partial<PickemStorageData>;
      if (parsed.picks) setPicks(parsed.picks);
      if (parsed.spreads) setCustomSpreads(parsed.spreads);
      if (parsed.atsMode !== undefined) setAtsMode(parsed.atsMode);
      setTransferModalOpen(false);
    } catch {
      setImportError("Invalid JSON configuration. Please check your text.");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-4">
      <Header
        seasonYear={seasonYear}
        weekNumber={weekNumber}
        isAutoSaved={isAutoSaved}
        atsMode={atsMode}
        isRefreshing={isRefreshing}
        onToggleAtsMode={() => setAtsMode((prev) => !prev)}
        onOpenTransferModal={openTransferModal}
        onRefresh={() => void fetchESPNData()}
      />

      <RecordSummary evaluation={evaluation} />

      <GameFilterBar
        activeFilter={activeFilter}
        counts={filterCounts}
        onSelectFilter={setActiveFilter}
      />

      {fetchError && (
        <div className="bg-amber-950/40 border border-amber-700/60 text-amber-300 text-xs rounded-xl px-4 py-2.5">
          {fetchError}
        </div>
      )}

      {loading ? (
        <div className="py-20 text-center text-slate-400 animate-pulse text-sm">
          Connecting to ESPN NFL live data feeds...
        </div>
      ) : games.length === 0 ? (
        <div className="py-16 text-center text-slate-400 bg-slate-900 border border-slate-800 rounded-xl">
          No games currently scheduled on ESPN for this week.
        </div>
      ) : filteredGames.length === 0 ? (
        <div className="py-14 text-center text-slate-400 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
          <p className="text-sm">No games match this filter right now.</p>
          <button
            type="button"
            onClick={() => setActiveFilter("all")}
            className="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg font-medium transition cursor-pointer"
          >
            Show All Games ({games.length})
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGames.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              pickedTeamId={picks[game.id]}
              customSpreads={customSpreads}
              atsMode={atsMode}
              isEditingSpread={editingSpreadGameId === game.id}
              onSelectPick={handleSelectPick}
              onStartEditingSpread={setEditingSpreadGameId}
              onStopEditingSpread={() => setEditingSpreadGameId(null)}
              onAdjustSpread={handleAdjustSpread}
              onResetSpread={handleResetSpread}
            />
          ))}
        </div>
      )}

      <TransferModal
        isOpen={transferModalOpen}
        payload={transferPayload}
        importError={importError}
        onChangePayload={setTransferPayload}
        onClose={() => setTransferModalOpen(false)}
        onImport={applyImport}
      />

      <footer className="text-center text-[11px] text-slate-500 pt-6 pb-2">
        Picks and custom spread lines are automatically retained across reloads.
        {lastRefreshed && ` • Last synced with ESPN: ${lastRefreshed}`}
      </footer>
    </div>
  );
}
