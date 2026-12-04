import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  normalizeEspnEvents,
  resolveWebhookPayload,
  type EspnEventRaw,
  type StoredPickemState,
  type WebhookPayload,
} from "./resolver.ts";

const ESPN_SCOREBOARD_URL =
  "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const legacyWebhookSecret = Deno.env.get("AGENT_WEBHOOK_SECRET")?.trim();
  const legacyTargetUserId = Deno.env.get("TARGET_USER_ID")?.trim();
  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim();
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { error: "Server misconfigured: missing Supabase credentials." },
      500
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  // Resolve the owner user_id: support both per-user API keys and the legacy owner secret
  let resolvedUserId: string | null = null;

  if (
    legacyWebhookSecret &&
    legacyTargetUserId &&
    constantTimeEquals(token, legacyWebhookSecret)
  ) {
    resolvedUserId = legacyTargetUserId;
  } else {
    const tokenHash = await sha256Hex(token);
    const { data: keyRow, error: keyError } = await supabase
      .from("user_api_keys")
      .select("user_id")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (keyError) {
      return jsonResponse({ error: keyError.message }, 500);
    }

    if (keyRow?.user_id) {
      resolvedUserId = keyRow.user_id as string;
      // Record last_used_at without blocking the request if it fails
      await supabase
        .from("user_api_keys")
        .update({ last_used_at: new Date().toISOString() })
        .eq("user_id", resolvedUserId);
    }
  }

  if (!resolvedUserId) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  // Fetch current week's ESPN scoreboard so the agent can reference teams by abbreviation
  let matchups: ReturnType<typeof normalizeEspnEvents> = [];
  let espnSeason: number | undefined;
  let espnWeek: number | undefined;
  let espnWarning: string | null = null;

  try {
    const espnRes = await fetch(ESPN_SCOREBOARD_URL, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: "https://www.espn.com/",
      },
    });

    if (espnRes.ok) {
      const espnJson = (await espnRes.json()) as {
        events?: EspnEventRaw[];
        week?: { number?: number };
        season?: { year?: number };
      };
      matchups = normalizeEspnEvents(espnJson.events || []);
      espnSeason = espnJson.season?.year;
      espnWeek = espnJson.week?.number;
    } else {
      espnWarning = `ESPN scoreboard returned HTTP ${espnRes.status}`;
    }
  } catch (err) {
    espnWarning =
      err instanceof Error ? err.message : "Failed to reach ESPN scoreboard";
  }

  // Load existing saved state
  const { data: existingRow, error: loadError } = await supabase
    .from("pickem_state")
    .select("picks, spreads, ats_mode, updated_at")
    .eq("user_id", resolvedUserId)
    .maybeSingle();

  if (loadError) {
    return jsonResponse({ error: loadError.message }, 500);
  }

  const existingState: StoredPickemState = {
    picks: existingRow?.picks ?? {},
    spreads: existingRow?.spreads ?? {},
    atsMode: existingRow?.ats_mode !== undefined ? existingRow.ats_mode : true,
  };

  if (req.method === "GET") {
    return jsonResponse({
      season: espnSeason,
      week: espnWeek,
      matchups,
      currentState: existingState,
      updatedAt: existingRow?.updated_at ?? null,
      ...(espnWarning ? { warning: espnWarning } : {}),
    });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed. Use GET or POST." }, 405);
  }

  let payload: WebhookPayload;
  try {
    payload = (await req.json()) as WebhookPayload;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  if (matchups.length === 0 && Array.isArray(payload.picks)) {
    return jsonResponse(
      {
        error: `Cannot resolve team abbreviations because ESPN scoreboard was unavailable (${espnWarning || "empty"}). You can still POST raw ESPN { gameId: teamId } maps.`,
      },
      502
    );
  }

  const resolved = resolveWebhookPayload(payload, matchups, existingState);
  const updatedAt = new Date().toISOString();

  const { error: saveError } = await supabase.from("pickem_state").upsert(
    {
      user_id: resolvedUserId,
      picks: resolved.nextState.picks,
      spreads: resolved.nextState.spreads,
      ats_mode: resolved.nextState.atsMode,
      updated_at: updatedAt,
    },
    { onConflict: "user_id" }
  );

  if (saveError) {
    return jsonResponse({ error: saveError.message }, 500);
  }

  return jsonResponse({
    ok: true,
    updatedAt,
    matchedPicks: resolved.matchedPicks,
    unmatchedPicks: resolved.unmatchedPicks,
    matchedSpreads: resolved.matchedSpreads,
    unmatchedSpreads: resolved.unmatchedSpreads,
    savedState: resolved.nextState,
    ...(espnWarning ? { warning: espnWarning } : {}),
  });
});
