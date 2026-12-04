import { useState } from "react";
import { Check, Cloud, LogOut, Mail, RefreshCw, X } from "lucide-react";

export type CloudSyncStatus = "idle" | "syncing" | "synced" | "error";

interface CloudSyncModalProps {
  isOpen: boolean;
  userEmail: string | null;
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  onSendMagicLink: (email: string) => Promise<void>;
  onForceSync: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export function CloudSyncModal({
  isOpen,
  userEmail,
  syncStatus,
  syncError,
  onSendMagicLink,
  onForceSync,
  onSignOut,
  onClose,
}: CloudSyncModalProps) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setSubmitting(true);
    setFormError(null);
    try {
      await onSendMagicLink(email.trim());
      setLinkSent(true);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to send magic link."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-sync-modal-title"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 max-w-md w-full space-y-4 shadow-2xl">
        <div className="flex justify-between items-center pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-emerald-400" />
            <h3
              id="cloud-sync-modal-title"
              className="font-bold text-slate-100"
            >
              Cloud Sync (Cross-Device)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {userEmail ? (
          <div className="space-y-4">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Signed in as
              </span>
              <p className="text-sm font-medium text-slate-100 break-all">
                {userEmail}
              </p>
              <p className="text-xs text-emerald-400">
                {syncStatus === "syncing"
                  ? "Syncing your picks with Supabase..."
                  : syncStatus === "error"
                    ? "Last sync encountered an error."
                    : "Picks & custom spreads auto-sync across all signed-in devices."}
              </p>
            </div>

            {syncError && (
              <p className="text-xs text-rose-400 bg-rose-950/30 border border-rose-800/60 rounded-lg p-2.5">
                {syncError}
              </p>
            )}

            <div className="flex justify-between items-center pt-1 gap-2">
              <button
                type="button"
                onClick={() => void onForceSync()}
                disabled={syncStatus === "syncing"}
                className="inline-flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 px-3 py-1.5 rounded-lg font-medium border border-slate-700 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncStatus === "syncing" ? "animate-spin" : ""}`}
                />
                Sync Now
              </button>

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 text-xs bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 px-3 py-1.5 rounded-lg font-medium border border-rose-800/60 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        ) : linkSent ? (
          <div className="space-y-3">
            <div className="bg-emerald-950/30 border border-emerald-700/50 rounded-lg p-3.5 flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
              <div className="text-xs text-slate-200 space-y-1">
                <p className="font-semibold text-emerald-300">
                  Magic link sent to {email}
                </p>
                <p className="text-slate-400">
                  Click the link in your email to sign in on this device. Your
                  picks will sync automatically.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setLinkSent(false);
                  onClose();
                }}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <p className="text-xs text-slate-400">
              Sign in with a 1-click email magic link to automatically sync your
              picks and custom spreads across your laptop and phone.
            </p>

            <div className="space-y-1">
              <label
                htmlFor="cloud-sync-email"
                className="block text-xs font-medium text-slate-300"
              >
                Email address
              </label>
              <input
                id="cloud-sync-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {formError && (
              <p className="text-xs text-rose-400 font-medium">{formError}</p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold px-4 py-1.5 rounded-lg cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                {submitting ? "Sending..." : "Send Magic Link"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
