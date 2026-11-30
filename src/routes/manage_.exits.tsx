import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { TickerLogo } from "@/components/ticker-logo";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { deleteBreakoutExit, listBreakoutExits, saveBreakoutExit, type BreakoutExit } from "@/lib/levels";

export const Route = createFileRoute("/manage_/exits")({ component: ExitsPage });

function ExitsPage() {
  const { user, isPending } = useCurrentUserState();
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [exits, setExits] = useState<BreakoutExit[]>([]);
  const [exitId, setExitId] = useState<number | null>(null);
  const [ticker, setTicker] = useState("");
  const [cost, setCost] = useState("");
  const [price, setPrice] = useState("");
  const [entered, setEntered] = useState("");
  const [left, setLeft] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"全部" | "止盈" | "止损">("全部");
  const [drop, setDrop] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(async (brief) => {
        if (!alive || !brief.isAdmin) return;
        setAllowed(true);
        setExits(await listBreakoutExits());
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [user]);

  if (isPending) return <main className="mx-auto max-w-3xl px-5 py-16" />;
  if (!user) return <RedirectToSignIn />;
  if (!allowed) return <main className="mx-auto max-w-3xl px-5 py-16 text-sm text-muted">这个账户不是管理员。</main>;

  const shown = exits
    .filter((item) => (kind === "全部" ? true : item.kind === kind))
    .filter((item) => item.ticker.includes(query.trim().toUpperCase()));

  return (
    <main className="mx-auto max-w-3xl px-5 py-14 md:py-20">
      <Link to="/manage" className="text-sm text-muted">返回更新位置</Link>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">历史止盈和历史止损。</h1>
      <p className="mt-3 text-sm leading-6 text-muted">离场价高于建仓价记为止盈，低于建仓价记为止损。改完会重新算进累计收益。</p>
      <form
        className="card-shadow mt-6 space-y-3 rounded-3xl bg-surface p-6"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setNote("");
          void saveBreakoutExit({ data: { id: exitId, ticker, cost, exitPrice: price, enteredOn: entered, exitedOn: left } })
            .then(async (saved) => {
              setExits(await listBreakoutExits());
              setNote(exitId == null ? `已加入${saved.kind} ${saved.ticker}` : `已修改 ${saved.ticker}`);
              setExitId(null);
              setTicker("");
              setCost("");
              setPrice("");
              setEntered("");
              setLeft("");
            })
            .catch((cause) => setNote(cause instanceof Error ? cause.message : "没有写入"))
            .finally(() => setBusy(false));
        }}
      >
        <Field label="股票代码" value={ticker} placeholder="例如 TSM" onChange={setTicker} />
        <Field label="建仓价格" value={cost} placeholder="成本" onChange={setCost} />
        <Field label="离场价格" value={price} placeholder="止盈或止损时的价格" onChange={setPrice} />
        <Field label="建仓日期" value={entered} placeholder="2026-11-10，可留空" onChange={setEntered} />
        <Field label="离场日期" value={left} placeholder="2026-11-10，可留空" onChange={setLeft} />
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className="h-12 rounded-full bg-ink px-6 text-sm font-medium text-surface disabled:opacity-60">
            {exitId == null ? "添加" : "保存修改"}
          </button>
          {exitId != null ? (
            <button
              type="button"
              className="h-12 rounded-full px-5 text-sm text-muted"
              onClick={() => {
                setExitId(null);
                setTicker("");
                setCost("");
                setPrice("");
                setEntered("");
                setLeft("");
              }}
            >
              取消
            </button>
          ) : null}
        </div>
        {note ? <p className="text-sm text-muted">{note}</p> : null}
      </form>
      <div className="mt-4 flex gap-2">
        {(["全部", "止盈", "止损"] as const).map((item) => (
          <button
            key={item}
            type="button"
            className={`h-9 rounded-full px-4 text-sm ${kind === item ? "bg-ink text-surface" : "bg-surface text-muted"}`}
            onClick={() => setKind(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <input
        value={query}
        placeholder="查找代码"
        onChange={(event) => setQuery(event.target.value)}
        className="mt-3 h-12 w-full rounded-full bg-surface px-5 text-base text-ink outline-none placeholder:text-faint"
      />
      <div className="mt-4 space-y-3">
        {shown.map((item) => (
          <article key={item.id} className="rounded-2xl bg-surface px-4 py-3 card-shadow">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 font-semibold text-ink">
                <TickerLogo ticker={item.ticker} />
                {item.ticker}
              </p>
              <p className={`text-sm font-semibold ${item.kind === "止盈" ? "text-[#00a650]" : "text-bad"}`}>{item.kind}</p>
            </div>
            <p className="mt-2 text-sm text-muted">
              建仓 {item.cost}
              {item.enteredOn ? ` · ${item.enteredOn}` : ""} · 离场 {item.exitPrice}
              {item.exitedOn ? ` · ${item.exitedOn}` : ""}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="h-9 rounded-full bg-bg px-4 text-sm text-ink"
                onClick={() => {
                  setExitId(item.id);
                  setTicker(item.ticker);
                  setCost(item.cost);
                  setPrice(item.exitPrice);
                  setEntered(item.enteredOn);
                  setLeft(item.exitedOn);
                  setDrop(null);
                }}
              >
                修改
              </button>
              {drop === item.id ? (
                <button
                  type="button"
                  className="h-9 rounded-full bg-bad px-4 text-sm text-white"
                  onClick={() => {
                    setBusy(true);
                    void deleteBreakoutExit({ data: { id: item.id } })
                      .then(async () => {
                        setExits(await listBreakoutExits());
                        setDrop(null);
                        setNote(`已删除 ${item.ticker}`);
                      })
                      .catch((cause) => setNote(cause instanceof Error ? cause.message : "没有删除"))
                      .finally(() => setBusy(false));
                  }}
                >
                  确认删除
                </button>
              ) : (
                <button type="button" className="h-9 rounded-full px-4 text-sm text-bad" onClick={() => setDrop(item.id)}>
                  删除
                </button>
              )}
            </div>
          </article>
        ))}
        {shown.length === 0 ? <p className="text-sm text-muted">暂无</p> : null}
      </div>
    </main>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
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
