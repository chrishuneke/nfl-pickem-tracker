import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CloudSyncModal,
  type CloudSyncStatus,
} from "./components/CloudSyncModal";
import { GameCard } from "./components/GameCard";
import { GameFilterBar } from "./components/GameFilterBar";
import { Header } from "./components/Header";
import { RecordSummary } from "./components/RecordSummary";
import { TransferModal } from "./components/TransferModal";
import { fetchEspnScoreboard } from "./services/espnApi";
import {
  isCloudSyncConfigured,
  loadCloudState,
  saveCloudState,
  sendMagicLink,
  setAccountPassword,
  signInWithPassword,
  signUpWithPassword,
  supabase,
  verifyEmailOtp,
} from "./services/supabase";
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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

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

  // Cloud Sync (Supabase) State
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [cloudHydrated, setCloudHydrated] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] =
    useState<CloudSyncStatus>("idle");
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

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
  const [installPromptEvent, setInstallPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Capture Android/Desktop Chrome's native PWA install prompt
  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPromptEvent(null);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  // Keep latest state in a ref for initial cloud upload on sign-in
  const latestStateRef = useRef<PickemStorageData>({
    picks,
    spreads: customSpreads,
    atsMode,
  });
  latestStateRef.current = { picks, spreads: customSpreads, atsMode };

  // Skip showing the "Auto-Saved" pill on initial mount
  const isFirstRender = useRef(true);
  // Prevent echoing freshly-fetched cloud state straight back to Supabase
  const skipNextCloudSaveRef = useRef(false);

  // Subscribe to Supabase Auth session
  useEffect(() => {
    if (!supabase) return;

    let isMounted = true;

    const hydrateForUser = async (uid: string) => {
      setCloudSyncStatus("syncing");
      setCloudSyncError(null);
      try {
        const cloudData = await loadCloudState(uid);
        if (!isMounted) return;

        if (cloudData) {
          skipNextCloudSaveRef.current = true;
          setPicks(cloudData.picks);
          setCustomSpreads(cloudData.spreads);
          setAtsMode(cloudData.atsMode);
        } else {
          // First time signing in: push current local picks/spreads to cloud
          await saveCloudState(uid, latestStateRef.current);
        }
        if (isMounted) {
          setCloudHydrated(true);
          setCloudSyncStatus("synced");
        }
      } catch (err) {
        if (!isMounted) return;
        console.error("Supabase load error:", err);
        setCloudSyncStatus("error");
        setCloudSyncError(
          err instanceof Error ? err.message : "Failed to load cloud picks."
        );
      }
    };

    const applySession = (session: { user?: { id: string; email?: string } } | null) => {
      const uid = session?.user?.id ?? null;
      const email = session?.user?.email ?? null;
      setUserId(uid);
      setUserEmail(email);

      if (uid) {
        void hydrateForUser(uid);
      } else {
        setCloudHydrated(false);
        setCloudSyncStatus("idle");
        setCloudSyncError(null);
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (isMounted) applySession(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (isMounted) applySession(session);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Save locally on every change, and debounce-sync to Supabase when signed in
  useEffect(() => {
    const state: PickemStorageData = { picks, spreads: customSpreads, atsMode };
    saveStorage(state);

    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    setIsAutoSaved(true);
    const savedPillTimer = setTimeout(() => setIsAutoSaved(false), 2000);

    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      return () => clearTimeout(savedPillTimer);
    }

    if (!userId || !cloudHydrated) {
      return () => clearTimeout(savedPillTimer);
    }

    setCloudSyncStatus("syncing");
    const cloudSaveTimer = setTimeout(() => {
      void saveCloudState(userId, state)
        .then(() => {
          setCloudSyncStatus("synced");
          setCloudSyncError(null);
        })
        .catch((err: unknown) => {
          console.error("Supabase save error:", err);
          setCloudSyncStatus("error");
          setCloudSyncError(
            err instanceof Error ? err.message : "Failed to sync to cloud."
          );
        });
    }, 400);

    return () => {
      clearTimeout(savedPillTimer);
      clearTimeout(cloudSaveTimer);
    };
  }, [picks, customSpreads, atsMode, userId, cloudHydrated]);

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

  const handleForceCloudSync = async () => {
    if (!userId) return;
    setCloudSyncStatus("syncing");
    setCloudSyncError(null);
    try {
      await saveCloudState(userId, latestStateRef.current);
      setCloudSyncStatus("synced");
    } catch (err) {
      setCloudSyncStatus("error");
      setCloudSyncError(
        err instanceof Error ? err.message : "Failed to sync to cloud."
      );
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setCloudModalOpen(false);
  };

  const handleInstallApp = async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    const { outcome } = await installPromptEvent.userChoice;
    if (outcome === "accepted") {
      setInstallPromptEvent(null);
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
        cloudSyncEnabled={isCloudSyncConfigured}
        userEmail={userEmail}
        cloudSyncStatus={cloudSyncStatus}
        canInstallApp={Boolean(installPromptEvent)}
        onToggleAtsMode={() => setAtsMode((prev) => !prev)}
        onOpenCloudSyncModal={() => setCloudModalOpen(true)}
        onOpenTransferModal={openTransferModal}
        onInstallApp={() => void handleInstallApp()}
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

      <CloudSyncModal
        isOpen={cloudModalOpen}
        userId={userId}
        userEmail={userEmail}
        syncStatus={cloudSyncStatus}
        syncError={cloudSyncError}
        onSignInWithPassword={signInWithPassword}
        onSignUpWithPassword={signUpWithPassword}
        onSetPassword={setAccountPassword}
        onSendMagicLink={sendMagicLink}
        onVerifyOtp={verifyEmailOtp}
        onForceSync={handleForceCloudSync}
        onSignOut={handleSignOut}
        onClose={() => setCloudModalOpen(false)}
      />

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
