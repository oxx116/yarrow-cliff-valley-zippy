import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { RequireAccess } from "@/components/require-access";
import { TickerLogo } from "@/components/ticker-logo";
import { DualMaSubNav } from "@/components/dual-ma-mini-chart";
import { scanProjectedCrosses, type ProjectedCrossItem, type ProjectedCrossPayload } from "@/lib/dual-ma-scanner";
import { markFreshNavigation } from "@/lib/scroll-restoration";

export const Route = createFileRoute("/dual-ma_/crosses")({ component: ProjectedCrossPage });

type Tf = "1d" | "1wk";

function money(v: number) {
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function CrossCard({ item }: { item: ProjectedCrossItem }) {
  const up = item.direction === "up";
  return (
    <Link
      to="/dual-ma"
      search={{ ticker: item.ticker, tf: item.timeframe }}
      onClick={() => markFreshNavigation()}
      className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(20,20,19,0.06)] ${
        up ? "border-[#A7F3D0] bg-[#F8FDFB]" : "border-[#FECACA] bg-[#FFFBFB]"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <TickerLogo ticker={item.ticker} size="compact" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[15px] font-extrabold tracking-tight text-[#141413]">{item.ticker}</span>
            <span className="rounded border border-[#E6E1D6] bg-white px-1 py-0.5 text-[9.5px] font-bold text-[#6B665C]">
              {item.timeframe === "1wk" ? "周K" : "日K"}
            </span>
          </div>
          <div className="max-w-[10rem] truncate text-[11px] text-[#8A8377]">{item.name}</div>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className={`whitespace-nowrap text-sm font-extrabold ${up ? "text-[#15803D]" : "text-[#B91C1C]"}`}>
          {item.crossedOn
            ? `美东 ${item.crossedOn.slice(5)} 已${up ? "金叉" : "死叉"}`
            : `${item.inDays} ${item.timeframe === "1wk" ? "周" : "根"}后${up ? "金叉" : "死叉"}`}
        </div>
        <div className="whitespace-nowrap text-[11px] tabular-nums text-[#6B665C]">{money(item.close)}</div>
      </div>
    </Link>
  );
}

function Board({ title, subtitle, items, tone, empty }: { title: string; subtitle: string; items: ProjectedCrossItem[]; tone: "up" | "down"; empty?: string }) {
  return (
    <section className="rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-[0_6px_22px_rgba(20,20,19,0.025)]">
      <div className="mb-3 flex items-center gap-2">
        <span className={`h-4 w-1 rounded-full ${tone === "up" ? "bg-[#15803D]" : "bg-[#B91C1C]"}`} />
        <div>
          <h2 className="text-base font-bold text-[#141413]">{title} <span className="text-[#8A8377]">{items.length}</span></h2>
          <p className="text-xs text-[#8A8377]">{subtitle}</p>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#8A8377]">{empty ?? "未来窗口内没有会扭转 MA20 方向的交叉"}</p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => <CrossCard key={`${item.ticker}-${item.timeframe}`} item={item} />)}
        </div>
      )}
    </section>
  );
}

function ProjectedCrossPage() {
  const [tf, setTf] = useState<Tf>("1d");
  const [payload, setPayload] = useState<ProjectedCrossPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    scanProjectedCrosses({ data: { timeframe: tf } })
      .then((res) => { if (alive) setPayload(res); })
      .catch(() => { if (alive) setPayload(null); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [tf]);

  const pending = payload?.items.filter((i) => i.crossedOn == null) ?? [];
  const done = payload?.items.filter((i) => i.crossedOn != null) ?? [];
  const up = pending.filter((i) => i.direction === "up");
  const down = pending.filter((i) => i.direction === "down");

  return (
    <RequireAccess>
      <div className="mx-auto max-w-7xl px-5 py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <DualMaSubNav active="crosses" />
          <div className="inline-flex rounded-xl border border-[#E6E1D6] bg-white p-0.5 text-xs">
            {(["1d", "1wk"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTf(key)}
                className={`rounded-lg px-3 py-1.5 font-semibold ${tf === key ? "bg-[#141413] text-white" : "text-[#6B665C]"}`}
              >
                {key === "1d" ? "日K" : "周K"}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <p className="py-16 text-center text-sm text-[#8A8377]">扫描中…</p>
        ) : (
          <div className="space-y-4">
            <Board title="金叉" subtitle="MA20 原本向下，推演上穿 MA60" items={up} tone="up" />
            <Board title="死叉" subtitle="MA20 原本向上，推演下穿 MA60" items={down} tone="down" />
            <Board title="推演成功" subtitle="已经交叉，保留 5 个交易日" items={done} tone="up" empty="近期没有推演成功的交叉" />
          </div>
        )}
      </div>
    </RequireAccess>
  );
}
