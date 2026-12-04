import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PickemStorageData } from "../types/nfl";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const isCloudSyncConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isCloudSyncConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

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
 * Send a passwordless Email Magic Link that redirects back to the current app URL.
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
