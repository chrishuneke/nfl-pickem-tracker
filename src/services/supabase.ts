import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PickemStorageData } from "../types/nfl";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const isCloudSyncConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const agentWebhookUrl: string | null = supabaseUrl
  ? `${supabaseUrl.replace(/\/$/, "")}/functions/v1/set-picks`
  : null;

export const supabase: SupabaseClient | null = isCloudSyncConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

export interface UserApiKeyMeta {
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

interface PickemStateRow {
  user_id: string;
  picks: PickemStorageData["picks"];
  spreads: PickemStorageData["spreads"];
  ats_mode: boolean;
  updated_at: string;
}

/**
 * Load the signed-in user's saved picks, spreads, and mode from Supabase.
 * Returns null if the user has not saved any cloud state yet.
 */
export async function loadCloudState(
  userId: string
): Promise<PickemStorageData | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("pickem_state")
    .select("picks, spreads, ats_mode")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) return null;

  const row = data as Pick<PickemStateRow, "picks" | "spreads" | "ats_mode">;
  return {
    picks: row.picks ?? {},
    spreads: row.spreads ?? {},
    atsMode: row.ats_mode !== undefined ? row.ats_mode : true,
  };
}

/**
 * Upsert the signed-in user's picks, spreads, and mode to Supabase.
 */
export async function saveCloudState(
  userId: string,
  state: PickemStorageData
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from("pickem_state").upsert(
    {
      user_id: userId,
      picks: state.picks,
      spreads: state.spreads,
      ats_mode: state.atsMode,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    throw error;
  }
}

/**
 * Sign in with email and password (works natively inside iOS Home Screen PWAs).
 */
export async function signInWithPassword(
  email: string,
  password: string
): Promise<void> {
  if (!supabase) {
    throw new Error("Cloud sync is not configured.");
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    throw error;
  }
}

/**
 * Create a new account with email and password.
 * Returns whether Supabase requires email confirmation before signing in.
 */
export async function signUpWithPassword(
  email: string,
  password: string
): Promise<{ needsEmailConfirmation: boolean }> {
  if (!supabase) {
    throw new Error("Cloud sync is not configured.");
  }

  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: redirectTo },
  });

  if (error) {
    throw error;
  }

  return { needsEmailConfirmation: !data.session };
}

/**
 * Set or update the password for the currently signed-in user
 * (useful if you originally signed in via Magic Link).
 */
export async function setAccountPassword(password: string): Promise<void> {
  if (!supabase) {
    throw new Error("Cloud sync is not configured.");
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    throw error;
  }
}

/**
 * Send a passwordless Email Magic Link & 6-digit OTP code.
 */
export async function sendMagicLink(email: string): Promise<void> {
  if (!supabase) {
    throw new Error("Cloud sync is not configured.");
  }

  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: {
      emailRedirectTo: redirectTo,
    },
  });

  if (error) {
    throw error;
  }
}

/**
 * Verify a 6-digit Email OTP code directly inside the app (ideal for iOS Home Screen PWAs).
 */
export async function verifyEmailOtp(
  email: string,
  token: string
): Promise<void> {
  if (!supabase) {
    throw new Error("Cloud sync is not configured.");
  }

  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "email",
  });

  if (error) {
    throw error;
  }
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function createRandomApiKey(): string {
  const randomBytes = new Uint8Array(24);
  crypto.getRandomValues(randomBytes);
  const hex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `gp_${hex}`;
}

/**
 * Fetch metadata about the signed-in user's active Agent API key (never returns plaintext).
 */
export async function loadUserApiKeyMeta(
  userId: string
): Promise<UserApiKeyMeta | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("user_api_keys")
    .select("key_prefix, created_at, last_used_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) return null;

  return {
    keyPrefix: data.key_prefix as string,
    createdAt: data.created_at as string,
    lastUsedAt: (data.last_used_at as string | null) ?? null,
  };
}

/**
 * Mint (or rotate) a personal Agent API key for the signed-in user.
 * Only the SHA-256 hash is stored in Supabase; the plaintext key is returned once.
 */
export async function generateUserApiKey(
  userId: string
): Promise<{ rawKey: string; meta: UserApiKeyMeta }> {
  if (!supabase) {
    throw new Error("Cloud sync is not configured.");
  }

  const rawKey = createRandomApiKey();
  const tokenHash = await sha256Hex(rawKey);
  const keyPrefix = `${rawKey.slice(0, 10)}...`;
  const createdAt = new Date().toISOString();

  const { error } = await supabase.from("user_api_keys").upsert(
    {
      user_id: userId,
      token_hash: tokenHash,
      key_prefix: keyPrefix,
      created_at: createdAt,
      last_used_at: null,
    },
    { onConflict: "user_id" }
  );

  if (error) {
    throw error;
  }

  return {
    rawKey,
    meta: { keyPrefix, createdAt, lastUsedAt: null },
  };
}

/**
 * Revoke the signed-in user's Agent API key.
 */
export async function revokeUserApiKey(userId: string): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase
    .from("user_api_keys")
    .delete()
    .eq("user_id", userId);

  if (error) {
    throw error;
  }
}
