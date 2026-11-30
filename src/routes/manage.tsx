import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ZoneChain } from "@/components/zones";
import { TickerLogo } from "@/components/ticker-logo";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { parseBrief, parseValueBand } from "@/lib/brief";
import {
  claimAdmin,
  deleteLevel,
  listLevels,
  refreshClosesOnly,
  refreshOpensOnly,
  saveLevel,
  type Level,
} from "@/lib/levels";

export const Route = createFileRoute("/manage")({ component: ManagePage });

const empty = {
  ticker: "",
  brief: "",
  value2026: "",
  value2027: "",
  comment: "",
};

function ManagePage() {
  const { user, isPending } = useCurrentUserState();
  const [access, setAccess] = useState<"loading" | "admin" | "locked" | "open">("loading");
  const [rows, setRows] = useState<Level[]>([]);
  const [draft, setDraft] = useState(empty);
  const [editing, setEditing] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [listQuery, setListQuery] = useState("");
  const [listNeedle, setListNeedle] = useState("");
  const parsed = parseBrief(draft.brief);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(async (brief) => {
        if (!alive) return;
        if (!brief.isAdmin) {
          setAccess("locked");
          return;
        }
        setAccess("admin");
        try {
          setRows(await listLevels());
        } catch (cause) {
          if (alive) setMessage(cause instanceof Error ? cause.message : "列表没有读出来");
        }
      })
      .catch(() => {
        if (alive) setAccess("locked");
      });
    return () => {
      alive = false;
    };
  }, [user]);

  if (isPending || (user && access === "loading")) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-16">
        <div className="h-10 w-40 rounded-full bg-surface" />
      </main>
    );
  }
  if (!user) return <RedirectToSignIn />;

  async function claim() {
    setBusy(true);
    setMessage("");
    try {
      const result = await claimAdmin();
      if (!result.isAdmin) {
        setAccess("locked");
        setMessage("管理员已经确定，不能再有第二个。");
        return;
      }
      setAccess("admin");
      setRows(await listLevels());
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "没有设成管理员");
    } finally {
      setBusy(false);
    }
  }

  async function pullOpens() {
    setBusy(true);
    setMessage("");
    try {
      const result = await refreshOpensOnly();
      setRows(await listLevels());
      setNote(`已更新 ${result.opens} 只股票的开盘价。`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "开盘价没有拉下来");
    } finally {
      setBusy(false);
    }
  }

  async function pullCloses() {
    setBusy(true);
    setMessage("");
    try {
      const result = await refreshClosesOnly();
      setRows(await listLevels());
      setNote(`已更新 ${result.closes} 只股票的收盘价。`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "收盘价没有拉下来");
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await saveLevel({ data: editing == null ? draft : { ...draft, id: editing } });
      setRows(await listLevels());
      setDraft(empty);
      setEditing(null);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "没有保存");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    setBusy(true);
    setMessage("");
    try {
      await deleteLevel({ data: { id } });
      setRows(await listLevels());
      if (editing === id) {
        setEditing(null);
        setDraft(empty);
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "没有删除");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-14 md:py-20">
      <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">更新位置。</h1>

      {access === "open" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void claim()}
          className="mt-8 h-12 rounded-full bg-ink px-6 text-sm font-medium text-surface disabled:opacity-60"
        >
          把这个账户设为管理员
        </button>
      ) : null}

      {access === "locked" ? <p className="mt-8 text-sm text-muted">这个账户不是管理员，不能改位置。</p> : null}

      {access === "admin" ? (
        <>
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void pullOpens()}
              className="h-11 rounded-full bg-ink px-5 text-sm font-medium text-surface disabled:opacity-60"
            >
              {busy ? "更新中…" : "更新开盘价"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void pullCloses()}
              className="h-11 rounded-full bg-ink px-5 text-sm font-medium text-surface disabled:opacity-60"
            >
              {busy ? "更新中…" : "更新收盘价"}
            </button>
            <Link
              to="/manage/returns"
              className="inline-flex h-11 items-center rounded-full bg-surface px-5 text-sm font-medium text-ink card-shadow"
            >
              累计投资收益
            </Link>
            <Link
              to="/manage/exits"
              className="inline-flex h-11 items-center rounded-full bg-surface px-5 text-sm font-medium text-ink card-shadow"
            >
              历史止盈止损
            </Link>
          </div>
          {note ? <p className="mt-3 text-sm text-muted">{note}</p> : null}
          <form onSubmit={save} className="card-shadow mt-6 space-y-4 rounded-3xl bg-surface p-5 md:p-6">
            <p className="text-sm font-semibold text-ink">{editing == null ? "添加股票" : `编辑 ${draft.ticker || "股票"}`}</p>
            <Field
              label="代码"
              value={draft.ticker}
              placeholder="不填则用正文第一行"
              onChange={(ticker) => setDraft({ ...draft, ticker })}
            />
            <label className="block text-sm text-muted">
              快评
              <textarea
                value={draft.comment}
                rows={5}
                placeholder="对这只股票的看法。用户搜索后会显示在代码下方。"
                onChange={(event) => setDraft({ ...draft, comment: event.target.value })}
                className="mt-1 w-full rounded-2xl bg-bg px-4 py-3 text-base leading-6 text-ink outline-none"
              />
            </label>
            <label className="block text-sm text-muted">
              支撑和压力
              <textarea
                value={draft.brief}
                rows={10}
                placeholder={"TSM\n支撑\n320-350（强）长线\n\n压力\n360-378（强）长线\n410-424（强）右侧突破"}
                onChange={(event) => {
                  const brief = event.target.value;
                  const next = parseBrief(brief);
                  setDraft((current) => ({
                    ...current,
                    brief,
                    ticker: current.ticker || next.ticker,
                  }));
                }}
                className="mt-1 w-full rounded-2xl bg-bg px-4 py-3 text-base leading-6 text-ink outline-none"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <ValueField
                label="2026 价值交易区间"
                value={draft.value2026}
                placeholder="258-476"
                onChange={(value2026) => setDraft({ ...draft, value2026 })}
              />
              <ValueField
                label="2027 价值交易区间"
                value={draft.value2027}
                placeholder="333-614"
                onChange={(value2027) => setDraft({ ...draft, value2027 })}
              />
            </div>
            {draft.brief.trim() ? (
              <div className="rounded-2xl bg-bg px-4 py-3">
                <p className="text-xs text-faint">
                  切出支撑 {parsed.support.length} 档，压力 {parsed.resistance.length} 档
                  {parsed.ticker ? `，代码 ${parsed.ticker}` : ""}
                </p>
                <ZoneChain support={parsed.support} resistance={parsed.resistance} close="" />
                {parsed.skipped.length > 0 ? (
                  <p className="mt-3 text-sm text-bad">没切开：{parsed.skipped.join("、")}</p>
                ) : null}
              </div>
            ) : null}
            {message ? <p className="text-sm text-bad">{message}</p> : null}
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={busy}
                className="h-11 rounded-full bg-ink px-5 text-sm font-medium text-surface disabled:opacity-60"
              >
                {editing == null ? "添加" : "保存"}
              </button>
              {editing != null ? (
                <button
                  type="button"
                  className="h-11 rounded-full px-4 text-sm text-muted"
                  onClick={() => {
                    setEditing(null);
                    setDraft(empty);
                  }}
                >
                  取消
                </button>
              ) : null}
            </div>
          </form>

          <form
            className="mt-8 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setListNeedle(listQuery.trim().toUpperCase());
            }}
          >
            <input
              value={listQuery}
              placeholder="搜索已添加的代码"
              autoComplete="off"
              onChange={(event) => {
                const next = event.target.value;
                setListQuery(next);
                setListNeedle(next.trim().toUpperCase());
              }}
              className="card-shadow h-12 min-w-0 flex-1 rounded-full bg-surface px-5 text-base text-ink outline-none placeholder:text-faint"
            />
            <button type="submit" className="h-12 shrink-0 rounded-full bg-ink px-5 text-sm font-medium text-surface">
              搜索
            </button>
          </form>

          <div className="mt-4 space-y-3">
            {rows
              .filter((level) => {
                if (!listNeedle) return true;
                return level.ticker.toUpperCase().includes(listNeedle) || level.name.toUpperCase().includes(listNeedle);
              })
              .map((level) => {
              const brief = parseBrief(level.brief);
              return (
                <article key={level.id} className="rounded-3xl bg-surface px-5 py-4 card-shadow">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="flex items-center gap-2 text-lg font-semibold text-ink">
                          <TickerLogo ticker={level.ticker || level.name} />
                          {level.ticker || level.name}
                        </span>
                        <span className="text-xs text-faint">{level.updatedOn}</span>
                      </p>
                      {level.name && level.name !== level.ticker ? <p className="mt-1 text-sm text-muted">{level.name}</p> : null}
                    </div>
                    {level.lastClose ? <p className="shrink-0 text-lg font-semibold tabular-nums tracking-tight">{level.lastClose}</p> : null}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full bg-bg px-2.5 py-1 text-muted">支撑 {brief.support.length}</span>
                    <span className="rounded-full bg-bg px-2.5 py-1 text-muted">压力 {brief.resistance.length}</span>
                    <span className="rounded-full bg-bg px-2.5 py-1 text-muted">2026 {valueText(level.value2026)}</span>
                    <span className="rounded-full bg-bg px-2.5 py-1 text-muted">2027 {valueText(level.value2027)}</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      className="h-9 rounded-full bg-bg px-4 text-sm text-ink"
                      onClick={() => {
                        setEditing(level.id);
                        setDraft({
                          ticker: level.ticker,
                          brief: level.brief,
                          value2026: level.value2026,
                          value2027: level.value2027,
                          comment: level.comment,
                        });
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="h-9 rounded-full px-3 text-sm text-bad"
                      onClick={() => void remove(level.id)}
                    >
                      删除
                    </button>
                  </div>
                </article>
              );
            })}
            {listNeedle &&
            rows.every(
              (level) =>
                !level.ticker.toUpperCase().includes(listNeedle) && !level.name.toUpperCase().includes(listNeedle),
            ) ? (
              <p className="py-6 text-center text-sm text-muted">没有这只股票</p>
            ) : null}
          </div>
        </>
      ) : null}
    </main>
  );
}

function valueText(raw: string) {
  const band = parseValueBand(raw);
  return band ? `${band.low}–${band.high}` : "暂无数据";
}

function ValueField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const band = parseValueBand(value);
  return (
    <label className="block text-sm text-muted">
      {label}
      <textarea
        value={value}
        rows={4}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-2xl bg-bg px-4 py-3 text-base leading-6 text-ink outline-none placeholder:text-faint"
      />
      {value.trim() ? (
        <span className={`mt-1 block text-xs ${band ? "text-faint" : "text-bad"}`}>
          {band ? `切出 ${band.low}–${band.high}，中位数 ${Math.round((band.low + band.high) / 2)}` : "没切开区间"}
        </span>
      ) : (
        <span className="mt-1 block text-xs text-faint">暂无数据</span>
      )}
    </label>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm text-muted">
      {label}
      <input
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-12 w-full rounded-2xl bg-bg px-4 text-base text-ink outline-none placeholder:text-faint"
      />
    </label>
  );
}
