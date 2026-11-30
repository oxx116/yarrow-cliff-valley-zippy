import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { TickerLogo } from "@/components/ticker-logo";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { deleteBreakoutEntry, listBreakoutBook, saveBreakoutEntry, type BreakoutHolding } from "@/lib/levels";

export const Route = createFileRoute("/manage_/returns")({ component: ReturnsPage });

function ReturnsPage() {
  const { user, isPending } = useCurrentUserState();
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [holdings, setHoldings] = useState<BreakoutHolding[]>([]);
  const [ticker, setTicker] = useState("");
  const [cost, setCost] = useState("");
  const [take, setTake] = useState("");
  const [stop, setStop] = useState("");
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [drop, setDrop] = useState("");

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(async (brief) => {
        if (!alive || !brief.isAdmin) return;
        setAllowed(true);
        setHoldings(await listBreakoutBook());
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [user]);

  if (isPending) return <main className="mx-auto max-w-3xl px-5 py-16" />;
  if (!user) return <RedirectToSignIn />;
  if (!allowed) return <main className="mx-auto max-w-3xl px-5 py-16 text-sm text-muted">这个账户不是管理员。</main>;

  return (
    <main className="mx-auto max-w-3xl px-5 py-14 md:py-20">
      <Link to="/manage" className="text-sm text-muted">返回更新位置</Link>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">右侧突破后的累计投资收益。</h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        这里只管理已经计入累计投资收益的股票。开盘价或收盘价触及止盈、止损后，会自动移出这个板块。止损必须低于止盈。
      </p>
      <form
        className="card-shadow mt-6 space-y-3 rounded-3xl bg-surface p-6"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setNote("");
          void saveBreakoutEntry({ data: { ticker, cost, takeProfit: take, stopLoss: stop } })
            .then(async () => {
              setHoldings(await listBreakoutBook());
              setNote(editing ? `已修改 ${ticker.trim().toUpperCase()}` : `已加入 ${ticker.trim().toUpperCase()}`);
              setTicker("");
              setCost("");
              setTake("");
              setStop("");
              setEditing(false);
            })
            .catch((cause) => setNote(cause instanceof Error ? cause.message : "没有写入"))
            .finally(() => setBusy(false));
        }}
      >
        <Field label="股票代码" value={ticker} placeholder="例如 TSM" onChange={editing ? () => undefined : setTicker} />
        <Field label="建仓价格" value={cost} placeholder="回踩当天的收盘价" onChange={setCost} />
        <Field label="止盈价格" value={take} placeholder="可以留空" onChange={setTake} />
        <Field label="止损价格" value={stop} placeholder="可以留空" onChange={setStop} />
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className="h-12 rounded-full bg-ink px-6 text-sm font-medium text-surface disabled:opacity-60">
            {editing ? "保存修改" : "添加"}
          </button>
          {editing ? (
            <button
              type="button"
              className="h-12 rounded-full px-5 text-sm text-muted"
              onClick={() => {
                setEditing(false);
                setTicker("");
                setCost("");
                setTake("");
                setStop("");
              }}
            >
              取消
            </button>
          ) : null}
        </div>
        {note ? <p className="text-sm text-muted">{note}</p> : null}
      </form>
      <input
        value={query}
        placeholder="查找代码"
        onChange={(event) => setQuery(event.target.value)}
        className="mt-4 h-12 w-full rounded-full bg-surface px-5 text-base text-ink outline-none placeholder:text-faint"
      />
      <div className="mt-4 space-y-3">
        {holdings
          .filter((item) => item.ticker.includes(query.trim().toUpperCase()))
          .map((item) => {
            const entry = Number(item.cost);
            const close = Number(item.close);
            const ret = Number.isFinite(entry) && entry > 0 && Number.isFinite(close) ? (close - entry) / entry : null;
            return (
              <article key={item.ticker} className="rounded-2xl bg-surface px-4 py-3 card-shadow">
                <div className="flex items-center justify-between gap-3">
                  <p className="flex items-center gap-2 font-semibold text-ink">
                    <TickerLogo ticker={item.ticker} />
                    {item.ticker}
                  </p>
                  <p className={`text-sm font-semibold tabular-nums ${ret == null ? "text-muted" : ret > 0 ? "text-[#00a650]" : ret < 0 ? "text-bad" : "text-muted"}`}>
                    {ret == null ? "—" : `${ret > 0 ? "+" : ret < 0 ? "-" : ""}${Math.abs(ret * 100).toFixed(2)}%`}
                  </p>
                </div>
                <p className="mt-2 text-sm text-muted">
                  建仓 {item.cost}
                  {item.enteredOn ? ` · ${item.enteredOn}` : ""}
                  {item.close ? ` · 现价 ${item.close}` : ""}
                </p>
                <p className="mt-1 text-sm text-muted">止盈 {item.takeProfit || "未设"} · 止损 {item.stopLoss || "未设"}</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className="h-9 rounded-full bg-bg px-4 text-sm text-ink"
                    onClick={() => {
                      setEditing(true);
                      setTicker(item.ticker);
                      setCost(item.cost);
                      setTake(item.takeProfit);
                      setStop(item.stopLoss);
                      setDrop("");
                    }}
                  >
                    修改
                  </button>
                  {drop === item.ticker ? (
                    <button
                      type="button"
                      className="h-9 rounded-full bg-bad px-4 text-sm text-white"
                      onClick={() => {
                        setBusy(true);
                        void deleteBreakoutEntry({ data: { ticker: item.ticker } })
                          .then(async () => {
                            setHoldings(await listBreakoutBook());
                            setDrop("");
                            setNote(`已移出 ${item.ticker}`);
                          })
                          .catch((cause) => setNote(cause instanceof Error ? cause.message : "没有删除"))
                          .finally(() => setBusy(false));
                      }}
                    >
                      确认删除
                    </button>
                  ) : (
                    <button type="button" className="h-9 rounded-full px-4 text-sm text-bad" onClick={() => setDrop(item.ticker)}>
                      删除
                    </button>
                  )}
                </div>
              </article>
            );
          })}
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
