import { createServerFn } from "@tanstack/react-start";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";
import type { DualMaBar } from "@/lib/dual-ma-core";
import type { StoredReplaySession } from "@/lib/replay-review";

export const REPLAY_HISTORY_RETENTION_DAYS = 90;
const RETENTION_MS = REPLAY_HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const LOCAL_STORAGE_KEY = "mt-dual-ma-replay-history-v1";
const MAX_STORED_SESSIONS = 200;

let replaySessionsTableReady = false;

async function ensureReplaySessionsTable(
  sql: Awaited<ReturnType<(typeof import("@/lib/db"))["getSql"]>>,
) {
  if (replaySessionsTableReady) return;
  await sql`
    create table if not exists dual_ma_replay_sessions (
      id text primary key,
      user_id text not null,
      ticker text not null,
      timeframe text not null,
      mode text not null,
      payload jsonb not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `;
  await sql`
    create index if not exists idx_dual_ma_replay_sessions_user_created
    on dual_ma_replay_sessions (user_id, created_at desc)
  `;
  replaySessionsTableReady = true;
}

function isWithinRetention(iso: string, nowMs = Date.now()): boolean {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return false;
  return nowMs - t <= RETENTION_MS;
}

const MAX_CHART_BARS = 900;

function sanitizeChartBars(raw: unknown): DualMaBar[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: DualMaBar[] = [];
  for (const item of raw.slice(-MAX_CHART_BARS)) {
    const b = item as Partial<DualMaBar> | null;
    if (
      !b ||
      (typeof b.time !== "string" && typeof b.time !== "number") ||
      typeof b.label !== "string" ||
      !Number.isFinite(b.o) ||
      !Number.isFinite(b.h) ||
      !Number.isFinite(b.l) ||
      !Number.isFinite(b.c)
    ) {
      continue;
    }
    out.push({
      t: Number.isFinite(b.t) ? Number(b.t) : 0,
      time: b.time,
      label: b.label.slice(0, 32),
      o: Number(b.o),
      h: Number(b.h),
      l: Number(b.l),
      c: Number(b.c),
      v: Number.isFinite(b.v) ? Number(b.v) : 0,
    });
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeSession(raw: unknown): StoredReplaySession | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Partial<StoredReplaySession>;
  if (
    typeof s.id !== "string" ||
    !s.id.trim() ||
    typeof s.ticker !== "string" ||
    !/^[A-Z0-9.-]{1,16}$/.test(s.ticker) ||
    !["15m", "60m", "1d", "1wk"].includes(String(s.timeframe)) ||
    (s.mode !== "random" && s.mode !== "manual") ||
    !s.stats ||
    !s.review ||
    !Array.isArray(s.actions)
  ) {
    return null;
  }

  // Cap equityCurve points at 220 via even downsampling so JSON payload stays crisp & fast
  const rawCurve = Array.isArray(s.stats.equityCurve) ? s.stats.equityCurve : [];
  let compactCurve = rawCurve;
  if (rawCurve.length > 220) {
    const step = (rawCurve.length - 1) / 219;
    compactCurve = Array.from({ length: 220 }, (_, i) => rawCurve[Math.round(i * step)]);
  }

  return {
    ...(s as StoredReplaySession),
    id: s.id.slice(0, 80),
    createdAt: typeof s.createdAt === "string" ? s.createdAt : new Date().toISOString(),
    updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : new Date().toISOString(),
    actions: s.actions.slice(0, 200),
    stats: {
      ...s.stats,
      equityCurve: compactCurve,
    },
    chartBars: sanitizeChartBars(s.chartBars),
  };
}

export const listReplaySessions = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<StoredReplaySession[]> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureReplaySessionsTable(sql);

    // Enforce 90-day retention automatically on read
    await sql`
      delete from dual_ma_replay_sessions
      where user_id = ${context.userId}
        and created_at < now() - (${REPLAY_HISTORY_RETENTION_DAYS} * interval '1 day')
    `;

    // Strip heavy chartBars from list payload; they are lazily fetched per session when a trade chart is opened
    const rows = await sql<{ payload: StoredReplaySession | string }>`
      select (payload - 'chartBars') as payload
      from dual_ma_replay_sessions
      where user_id = ${context.userId}
        and created_at >= now() - (${REPLAY_HISTORY_RETENTION_DAYS} * interval '1 day')
      order by updated_at desc
      limit ${MAX_STORED_SESSIONS}
    `;

    const out: StoredReplaySession[] = [];
    for (const row of rows) {
      const parsed =
        typeof row.payload === "string"
          ? (JSON.parse(row.payload) as unknown)
          : row.payload;
      const clean = sanitizeSession(parsed);
      if (clean) out.push(clean);
    }
    return out;
  });

export const saveReplaySession = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const clean = sanitizeSession((input as { session?: unknown })?.session);
    if (!clean) throw new Error("无效的训练记录数据");
    return { session: clean };
  })
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureReplaySessionsTable(sql);

    const s = data.session;
    // Prune records older than 90 days for this user
    await sql`
      delete from dual_ma_replay_sessions
      where user_id = ${context.userId}
        and created_at < now() - (${REPLAY_HISTORY_RETENTION_DAYS} * interval '1 day')
    `;

    await sql`
      insert into dual_ma_replay_sessions (id, user_id, ticker, timeframe, mode, payload, created_at, updated_at)
      values (
        ${s.id},
        ${context.userId},
        ${s.ticker},
        ${s.timeframe},
        ${s.mode},
        ${JSON.stringify(s)}::jsonb,
        ${s.createdAt}::timestamptz,
        ${s.updatedAt}::timestamptz
      )
      on conflict (id) do update
      set payload = excluded.payload,
          updated_at = excluded.updated_at
      where dual_ma_replay_sessions.user_id = ${context.userId}
    `;

    return { ok: true };
  });

export const getReplaySessionChartBars = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const id = String((input as { id?: unknown })?.id ?? "").trim();
    if (!id || id.length > 80) throw new Error("无效记录 ID");
    return { id };
  })
  .handler(async ({ data, context }): Promise<DualMaBar[]> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureReplaySessionsTable(sql);
    const rows = await sql<{ bars: unknown }>`
      select payload->'chartBars' as bars
      from dual_ma_replay_sessions
      where id = ${data.id}
        and user_id = ${context.userId}
      limit 1
    `;
    const raw = rows[0]?.bars;
    const parsed = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
    return sanitizeChartBars(parsed) ?? [];
  });

export const deleteReplaySession = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const id = String((input as { id?: unknown })?.id ?? "").trim();
    if (!id || id.length > 80) throw new Error("无效记录 ID");
    return { id };
  })
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureReplaySessionsTable(sql);

    await sql`
      delete from dual_ma_replay_sessions
      where id = ${data.id}
        and user_id = ${context.userId}
    `;
    return { ok: true };
  });

// =============================================================================
// Client-Side Local Mirror (instant hydration + offline fallback, 90-day pruned)
// =============================================================================
export function loadLocalReplaySessions(): StoredReplaySession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const nowMs = Date.now();
    const valid = parsed
      .map((item) => sanitizeSession(item))
      .filter((s): s is StoredReplaySession => s != null && isWithinRetention(s.createdAt, nowMs))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .slice(0, MAX_STORED_SESSIONS);
    return valid;
  } catch {
    return [];
  }
}

export function saveLocalReplaySessions(sessions: StoredReplaySession[]): void {
  if (typeof window === "undefined") return;
  try {
    const nowMs = Date.now();
    // Keep local mirror lightweight (localStorage quota): chartBars live in Postgres and are fetched on demand
    const pruned = sessions
      .filter((s) => isWithinRetention(s.createdAt, nowMs))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .slice(0, MAX_STORED_SESSIONS)
      .map(({ chartBars: _omit, ...rest }) => rest);
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // ignore quota errors
  }
}

export function mergeReplaySessions(
  remote: StoredReplaySession[],
  local: StoredReplaySession[],
): StoredReplaySession[] {
  const nowMs = Date.now();
  const byId = new Map<string, StoredReplaySession>();
  for (const s of [...local, ...remote]) {
    if (!isWithinRetention(s.createdAt, nowMs)) continue;
    const prev = byId.get(s.id);
    if (!prev || Date.parse(s.updatedAt) >= Date.parse(prev.updatedAt)) {
      byId.set(s.id, s);
    }
  }
  return [...byId.values()]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, MAX_STORED_SESSIONS);
}

export function upsertReplaySessionInList(
  list: StoredReplaySession[],
  next: StoredReplaySession,
): StoredReplaySession[] {
  return mergeReplaySessions([next], list);
}

export function remainingRetentionDays(createdAtIso: string, nowMs = Date.now()): number {
  const createdMs = Date.parse(createdAtIso);
  if (!Number.isFinite(createdMs)) return REPLAY_HISTORY_RETENTION_DAYS;
  const elapsedDays = Math.floor((nowMs - createdMs) / (24 * 60 * 60 * 1000));
  return Math.max(0, REPLAY_HISTORY_RETENTION_DAYS - elapsedDays);
}
