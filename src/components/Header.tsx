import { Check, Cloud, CloudOff, Download, RefreshCw } from "lucide-react";
import type { CloudSyncStatus } from "./CloudSyncModal";

interface HeaderProps {
  seasonYear?: number;
  weekNumber?: number;
  isAutoSaved: boolean;
  atsMode: boolean;
  isRefreshing: boolean;
  cloudSyncEnabled: boolean;
  userEmail: string | null;
  cloudSyncStatus: CloudSyncStatus;
  canInstallApp: boolean;
  onToggleAtsMode: () => void;
  onOpenCloudSyncModal: () => void;
  onOpenTransferModal: () => void;
  onInstallApp: () => void;
  onRefresh: () => void;
}

export function Header({
  seasonYear,
  weekNumber,
  isAutoSaved,
  atsMode,
  isRefreshing,
  cloudSyncEnabled,
  userEmail,
  cloudSyncStatus,
  canInstallApp,
  onToggleAtsMode,
  onOpenCloudSyncModal,
  onOpenTransferModal,
  onInstallApp,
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

        {cloudSyncEnabled && (
          <button
            type="button"
            onClick={onOpenCloudSyncModal}
            title={
              userEmail
                ? `Cloud Sync active (${userEmail})`
                : "Sign in to sync picks across devices"
            }
            className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border font-medium transition cursor-pointer ${
              userEmail
                ? cloudSyncStatus === "error"
                  ? "bg-rose-950/50 border-rose-700 text-rose-300 hover:bg-rose-900/50"
                  : "bg-emerald-950/50 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/50"
                : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200"
            }`}
          >
            {cloudSyncStatus === "error" ? (
              <CloudOff className="w-3.5 h-3.5" />
            ) : (
              <Cloud
                className={`w-3.5 h-3.5 ${cloudSyncStatus === "syncing" ? "animate-pulse" : ""}`}
              />
            )}
            {userEmail
              ? cloudSyncStatus === "syncing"
                ? "Syncing..."
                : cloudSyncStatus === "error"
                  ? "Sync Error"
                  : "Synced"
              : "Cloud Sync"}
          </button>
        )}

        {canInstallApp && (
          <button
            type="button"
            onClick={onInstallApp}
            className="inline-flex items-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 border border-emerald-500 text-white px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer shadow"
          >
            <Download className="w-3.5 h-3.5" />
            Install App
          </button>
        )}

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
