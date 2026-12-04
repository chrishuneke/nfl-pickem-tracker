import { useEffect, useState } from "react";
import {
  Bot,
  Check,
  Cloud,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import {
  agentWebhookUrl,
  generateUserApiKey,
  loadUserApiKeyMeta,
  revokeUserApiKey,
  type UserApiKeyMeta,
} from "../services/supabase";

export type CloudSyncStatus = "idle" | "syncing" | "synced" | "error";

interface CloudSyncModalProps {
  isOpen: boolean;
  userId: string | null;
  userEmail: string | null;
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  onSignInWithPassword: (email: string, password: string) => Promise<void>;
  onSignUpWithPassword: (
    email: string,
    password: string
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  onSetPassword: (password: string) => Promise<void>;
  onSendMagicLink: (email: string) => Promise<void>;
  onVerifyOtp: (email: string, code: string) => Promise<void>;
  onForceSync: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

function buildAgentPrompt(webhookUrl: string, apiKey: string): string {
  return `Update my NFL Pick'em tracker using this webhook:
- URL: ${webhookUrl}
- Header: Authorization: Bearer ${apiKey}
- Step 1: GET the URL to inspect this week's matchups (exact team abbreviations & defaultSpread) and currentState.
- Step 2: POST JSON { "picks": ["DET", "PHI"], "spreads": { "DET": -5.5 }, "atsMode": true, "merge": true } to save picks and optional custom spreads (away spreads auto-invert to home line).`;
}

export function CloudSyncModal({
  isOpen,
  userId,
  userEmail,
  syncStatus,
  syncError,
  onSignInWithPassword,
  onSignUpWithPassword,
  onSetPassword,
  onSendMagicLink,
  onVerifyOtp,
  onForceSync,
  onSignOut,
  onClose,
}: CloudSyncModalProps) {
  // Signed-out auth form state
  const [authMethod, setAuthMethod] = useState<"password" | "magic_link">(
    "password"
  );
  const [passwordMode, setPasswordMode] = useState<"signin" | "signup">(
    "signin"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const [signupNotice, setSignupNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Signed-in password update state
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Per-user AI Agent API Key state
  const [keyMeta, setKeyMeta] = useState<UserApiKeyMeta | null>(null);
  const [keyLoading, setKeyLoading] = useState(false);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<"key" | "prompt" | null>(null);

  useEffect(() => {
    if (!isOpen || !userId) {
      setNewRawKey(null);
      setKeyError(null);
      setShowPasswordForm(false);
      setNewPassword("");
      setPasswordSaved(false);
      setPasswordError(null);
      return;
    }

    let active = true;
    setKeyLoading(true);
    setKeyError(null);
    void loadUserApiKeyMeta(userId)
      .then((meta) => {
        if (active) setKeyMeta(meta);
      })
      .catch((err: unknown) => {
        if (active) {
          setKeyError(
            err instanceof Error ? err.message : "Could not load API key info."
          );
        }
      })
      .finally(() => {
        if (active) setKeyLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, userId]);

  if (!isOpen) return null;

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      setFormError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setSignupNotice(null);
    try {
      if (passwordMode === "signin") {
        await onSignInWithPassword(email.trim(), password);
        setPassword("");
      } else {
        const { needsEmailConfirmation } = await onSignUpWithPassword(
          email.trim(),
          password
        );
        setPassword("");
        if (needsEmailConfirmation) {
          setSignupNotice(
            `Account created! Check ${email.trim()} to confirm your email, then sign in.`
          );
        }
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Authentication failed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleMagicLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setSubmitting(true);
    setFormError(null);
    try {
      await onSendMagicLink(email.trim());
      setOtpCode("");
      setLinkSent(true);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to send sign-in email."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpCode.replace(/\s+/g, "");
    if (!email.trim() || cleaned.length < 6) return;

    setVerifyingOtp(true);
    setFormError(null);
    try {
      await onVerifyOtp(email.trim(), cleaned);
      setLinkSent(false);
      setOtpCode("");
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Invalid or expired code. Please try again."
      );
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setPasswordError("Password must be at least 6 characters.");
      return;
    }

    setSavingPassword(true);
    setPasswordError(null);
    try {
      await onSetPassword(newPassword);
      setNewPassword("");
      setPasswordSaved(true);
      setTimeout(() => {
        setPasswordSaved(false);
        setShowPasswordForm(false);
      }, 1500);
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : "Failed to save password."
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleGenerateKey = async () => {
    if (!userId) return;
    setKeyLoading(true);
    setKeyError(null);
    try {
      const { rawKey, meta } = await generateUserApiKey(userId);
      setKeyMeta(meta);
      setNewRawKey(rawKey);
    } catch (err) {
      setKeyError(
        err instanceof Error ? err.message : "Failed to generate API key."
      );
    } finally {
      setKeyLoading(false);
    }
  };

  const handleRevokeKey = async () => {
    if (!userId) return;
    setKeyLoading(true);
    setKeyError(null);
    try {
      await revokeUserApiKey(userId);
      setKeyMeta(null);
      setNewRawKey(null);
    } catch (err) {
      setKeyError(
        err instanceof Error ? err.message : "Failed to revoke API key."
      );
    } finally {
      setKeyLoading(false);
    }
  };

  const handleCopy = async (text: string, type: "key" | "prompt") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Clipboard may be blocked
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-sync-modal-title"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 max-w-md w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-emerald-400" />
            <h3
              id="cloud-sync-modal-title"
              className="font-bold text-slate-100"
            >
              Cloud Sync &amp; AI Agent Access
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
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  Signed in as
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordForm((prev) => !prev);
                    setPasswordError(null);
                    setPasswordSaved(false);
                  }}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
                >
                  {showPasswordForm ? "Cancel" : "Set / Change Password"}
                </button>
              </div>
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

              {showPasswordForm && (
                <form
                  onSubmit={handleUpdatePassword}
                  className="pt-2.5 mt-2 border-t border-slate-800 space-y-2"
                >
                  <label
                    htmlFor="account-new-password"
                    className="block text-[11px] text-slate-400"
                  >
                    Set a password to sign in directly on your iPhone Home
                    Screen app:
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="account-new-password"
                      type="password"
                      autoComplete="new-password"
                      minLength={6}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (6+ chars)"
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="text-xs bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                    >
                      {savingPassword
                        ? "Saving..."
                        : passwordSaved
                          ? "Saved!"
                          : "Save"}
                    </button>
                  </div>
                  {passwordError && (
                    <p className="text-[11px] text-rose-400">{passwordError}</p>
                  )}
                </form>
              )}
            </div>

            {syncError && (
              <p className="text-xs text-rose-400 bg-rose-950/30 border border-rose-800/60 rounded-lg p-2.5">
                {syncError}
              </p>
            )}

            {/* AI Agent Personal Webhook Key Section */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-indigo-400" />
                  <span className="text-xs font-bold text-slate-200">
                    AI Agent Webhook Key
                  </span>
                </div>
                {keyMeta && (
                  <span className="text-[10px] font-mono bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded">
                    {keyMeta.keyPrefix}
                  </span>
                )}
              </div>

              <p className="text-[11px] text-slate-400">
                Generate a personal Bearer token so your AI agent can read this
                week&apos;s matchups and update only your picks remotely.
              </p>

              {newRawKey && (
                <div className="bg-emerald-950/30 border border-emerald-700/50 rounded-lg p-2.5 space-y-2">
                  <p className="text-[11px] font-semibold text-emerald-300">
                    Copy your key now — it won&apos;t be shown again:
                  </p>
                  <code className="block bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[11px] font-mono text-emerald-400 break-all select-all">
                    {newRawKey}
                  </code>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(newRawKey, "key")}
                      className="inline-flex items-center gap-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1 rounded border border-slate-700 cursor-pointer"
                    >
                      {copiedType === "key" ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          Copied Key
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy Key
                        </>
                      )}
                    </button>
                    {agentWebhookUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          if (agentWebhookUrl) {
                            void handleCopy(
                              buildAgentPrompt(agentWebhookUrl, newRawKey),
                              "prompt"
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[11px] bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1 rounded font-medium cursor-pointer"
                      >
                        {copiedType === "prompt" ? (
                          <>
                            <Check className="w-3 h-3" />
                            Copied Agent Prompt
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy Agent Instructions
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {keyMeta?.lastUsedAt && (
                <p className="text-[10px] text-slate-500">
                  Last used by agent:{" "}
                  {new Date(keyMeta.lastUsedAt).toLocaleString()}
                </p>
              )}

              {keyError && (
                <p className="text-[11px] text-rose-400">{keyError}</p>
              )}

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleGenerateKey()}
                  disabled={keyLoading}
                  className="inline-flex items-center gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white px-3 py-1.5 rounded-lg font-medium cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {keyMeta ? "Regenerate Key" : "Generate Agent Key"}
                </button>

                {keyMeta && (
                  <button
                    type="button"
                    onClick={() => void handleRevokeKey()}
                    disabled={keyLoading}
                    className="inline-flex items-center gap-1 text-xs bg-slate-800 hover:bg-rose-950/60 text-slate-300 hover:text-rose-300 px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-rose-800/60 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Revoke
                  </button>
                )}
              </div>
            </div>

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
        ) : (
          <div className="space-y-3">
            {/* Auth Method Toggle */}
            <div className="grid grid-cols-2 bg-slate-950 border border-slate-800 rounded-lg p-1 gap-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMethod("password");
                  setFormError(null);
                  setSignupNotice(null);
                  setLinkSent(false);
                }}
                className={`inline-flex items-center justify-center gap-1.5 text-xs py-1.5 rounded-md font-semibold transition cursor-pointer ${
                  authMethod === "password"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Email &amp; Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod("magic_link");
                  setFormError(null);
                  setSignupNotice(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 text-xs py-1.5 rounded-md font-semibold transition cursor-pointer ${
                  authMethod === "magic_link"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Magic Link
              </button>
            </div>

            {authMethod === "password" ? (
              <form onSubmit={handlePasswordSubmit} className="space-y-3">
                <p className="text-xs text-slate-400">
                  {passwordMode === "signin"
                    ? "Sign in with your email and password to sync picks across your laptop, phone, and Home Screen app."
                    : "Create a free account to auto-sync picks across devices and mint a personal AI Agent key."}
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
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cloud-sync-password"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Password
                  </label>
                  <input
                    id="cloud-sync-password"
                    type="password"
                    autoComplete={
                      passwordMode === "signin"
                        ? "current-password"
                        : "new-password"
                    }
                    minLength={6}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {signupNotice && (
                  <p className="text-xs text-emerald-400 bg-emerald-950/30 border border-emerald-700/50 rounded-lg p-2.5">
                    {signupNotice}
                  </p>
                )}

                {formError && (
                  <p className="text-xs text-rose-400 font-medium">
                    {formError}
                  </p>
                )}

                <div className="flex justify-between items-center pt-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPasswordMode((prev) =>
                        prev === "signin" ? "signup" : "signin"
                      );
                      setFormError(null);
                      setSignupNotice(null);
                    }}
                    className="text-xs text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
                  >
                    {passwordMode === "signin"
                      ? "Need an account? Sign up"
                      : "Already have an account? Sign in"}
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="text-xs bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold px-4 py-1.5 rounded-lg cursor-pointer"
                  >
                    {submitting
                      ? "Please wait..."
                      : passwordMode === "signin"
                        ? "Sign In"
                        : "Create Account"}
                  </button>
                </div>
              </form>
            ) : linkSent ? (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <div className="bg-emerald-950/30 border border-emerald-700/50 rounded-lg p-3.5 flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                  <div className="text-xs text-slate-200 space-y-1">
                    <p className="font-semibold text-emerald-300">
                      Sign-in link sent to {email}
                    </p>
                    <p className="text-slate-400">
                      Click the link in your email, or enter a 6-digit code if
                      shown:
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cloud-sync-otp"
                    className="block text-xs font-medium text-slate-300"
                  >
                    6-digit verification code (optional)
                  </label>
                  <input
                    id="cloud-sync-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-center font-mono text-lg tracking-[0.35em] text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {formError && (
                  <p className="text-xs text-rose-400 font-medium">
                    {formError}
                  </p>
                )}

                <div className="flex justify-between items-center pt-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLinkSent(false);
                      setOtpCode("");
                      setFormError(null);
                    }}
                    className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1.5 cursor-pointer"
                  >
                    Use different email
                  </button>

                  <button
                    type="submit"
                    disabled={verifyingOtp || otpCode.trim().length < 6}
                    className="text-xs bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold px-4 py-1.5 rounded-lg cursor-pointer"
                  >
                    {verifyingOtp ? "Verifying..." : "Verify Code"}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleMagicLinkSubmit} className="space-y-3">
                <p className="text-xs text-slate-400">
                  We&apos;ll email you a 1-click sign-in link (best for desktop
                  or Android browsers).
                </p>

                <div className="space-y-1">
                  <label
                    htmlFor="cloud-sync-magic-email"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Email address
                  </label>
                  <input
                    id="cloud-sync-magic-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {formError && (
                  <p className="text-xs text-rose-400 font-medium">
                    {formError}
                  </p>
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
        )}
      </div>
    </div>
  );
}
