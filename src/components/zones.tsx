import { etDateLabel, gapNotice, isRightBreak, layoutChain, usEasternStamp, type PlacedZone, type Side, type Zone } from "@/lib/brief";

function zoneDistance(zone: PlacedZone, price: number) {
  const low = Number(zone.low);
  const high = Number(zone.high);
  if (price >= low && price <= high) return 0;
  if (price < low) return low - price;
  return price - high;
}

function nearestTwo(zones: PlacedZone[], price: number) {
  const picked = [...zones]
    .sort((a, b) => zoneDistance(a, price) - zoneDistance(b, price) || Number(b.high) - Number(a.high))
    .slice(0, 2);
  picked.sort((a, b) => Number(b.high) - Number(a.high) || Number(b.low) - Number(a.low));
  return picked;
}

function parseNumeric(raw: string | undefined) {
  if (!raw) return Number.NaN;
  const cleaned = raw.replace(/[^0-9.-]/g, "");
  if (!cleaned) return Number.NaN;
  return Number(cleaned);
}

function formatQuote(raw: string | undefined) {
  const value = parseNumeric(raw);
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(3);
}

function signed(value: number, digits: number) {
  const text = Math.abs(value).toFixed(digits);
  if (value > 0) return `+${text}`;
  if (value < 0) return `-${text}`;
  return text;
}

function quoteMove(close: string | undefined, open: string | undefined) {
  const now = parseNumeric(close);
  const before = parseNumeric(open);
  if (!Number.isFinite(now) || !Number.isFinite(before) || before === 0) return null;
  const delta = now - before;
  return { delta, pct: (delta / before) * 100, up: delta > 0, down: delta < 0 };
}

function distanceBadge(zone: PlacedZone, price: number) {
  if (!Number.isFinite(price) || price <= 0) return null;
  const low = Number(zone.low);
  const high = Number(zone.high);
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
  if (price >= low && price <= high) return null;
  if (price < low) {
    const pct = ((low - price) / price) * 100;
    return { text: `距下沿 +${pct.toFixed(1)}%`, tone: "border-[#FECACA]/80 bg-[#FEF2F2] text-[#DC2626]" };
  }
  const pct = ((high - price) / price) * 100;
  return { text: `距上沿 ${pct.toFixed(1)}%`, tone: "border-[#A7F3D0]/80 bg-[#ECFDF5] text-[#047857]" };
}

export function ZoneChain({
  support,
  resistance,
  close,
  closeAt,
  openAt,
  open,
  prevClose,
  supportAt,
  resistanceAt,
}: {
  support: Zone[];
  resistance: Zone[];
  close?: string;
  closeAt?: string;
  openAt?: string;
  open?: string;
  prevClose?: string;
  supportAt?: string;
  resistanceAt?: string;
}) {
  const { above, below, current } = layoutChain(support, resistance, close ?? "");
  const closeDate = etDateLabel(closeAt ?? "");
  const openDate = etDateLabel(openAt ?? "");
  const notice = gapNotice(
    support,
    resistance,
    open ?? "",
    prevClose ?? "",
    close ?? "",
    current?.role ?? null,
  );
  const move = quoteMove(close, open);
  const price = parseNumeric(close);
  const hasPrice = Boolean(close?.trim()) && Number.isFinite(price) && price > 0;
  const hasQuoteBlock = hasPrice || Boolean(open?.trim());

  const pressure = hasPrice ? nearestTwo(above, price) : above.slice(0, 2);
  const supportZones = hasPrice ? nearestTwo(below, price) : below.slice(0, 2);

  const priceTone = move?.up ? "text-[#047857]" : move?.down ? "text-[#DC2626]" : "text-[#0F172A]";
  const currentTone =
    current?.role === "支撑"
      ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
      : current?.role === "压力"
        ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
        : "border-[#CBD5E1] bg-[#F8FAFC] text-[#1E3A8A]";
  const topLineColor =
    current?.role === "支撑"
      ? "bg-[#10B981]"
      : current?.role === "压力"
        ? "bg-[#EF4444]"
        : "bg-[#1E3A8A]";
  const statusDotColor =
    current?.role === "支撑"
      ? "bg-[#10B981]"
      : current?.role === "压力"
        ? "bg-[#EF4444]"
        : "bg-[#1E3A8A]";

  return (
    <div className="flex flex-1 flex-col justify-between gap-2.5">
      {/* Tier 1: Resistance Zones */}
      <ZoneBlock title="压力" zones={pressure} editedAt={resistanceAt} close={close} />

      {/* Tier 2: Core Current Price & Open Positioning Card */}
      {hasQuoteBlock ? (
        <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <span className={`absolute top-0 right-0 left-0 h-[1.5px] ${topLineColor}`} />
          <div className="px-4 py-3">
            {/* Top Status Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${currentTone}`}
              >
                <span className={`size-1.5 rounded-full ${statusDotColor}`} />
                {current ? `当前处于${current.role}区` : "实时行情"}
              </span>
              {current ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tabular-nums tracking-tight text-[#0F172A]">
                    {current.low}–{current.high}
                  </span>
                  <StrengthMark strength={current.strength} />
                </div>
              ) : null}
            </div>

            {/* Middle Dual Cards: Open (Left) & Latest/Close (Right) */}
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2 sm:items-stretch">
              <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#64748B]">开盘价</p>
                  {openDate ? (
                    <span className="text-[11px] tabular-nums text-[#94A3B8]">ET {openDate}</span>
                  ) : null}
                </div>
                <p className="mt-1 text-xl font-bold tabular-nums tracking-tight text-[#0F172A] sm:text-2xl">
                  {formatQuote(open)}
                </p>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F172A]">收盘 / 最新</p>
                  {closeDate ? (
                    <span className="text-[11px] tabular-nums text-[#94A3B8]">ET {closeDate}</span>
                  ) : null}
                </div>
                <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                  <p className={`text-[28px] font-extrabold tabular-nums tracking-tight leading-none sm:text-[30px] ${priceTone}`}>
                    {formatQuote(close)}
                  </p>
                  {move ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                        move.up
                          ? "bg-[#ECFDF5] text-[#047857]"
                          : move.down
                            ? "bg-[#FEF2F2] text-[#DC2626]"
                            : "bg-[#F1F5F9] text-[#475569]"
                      }`}
                    >
                      {move.up ? "▲" : move.down ? "▼" : ""}
                      {signed(move.delta, 3)} ({signed(move.pct, 2)}%)
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Bottom One-Line Open/Gap Commentary Bar */}
            {notice ? (
              <p className="mt-2.5 rounded-xl border border-[#FECACA]/80 bg-[#FFF5F5] px-3 py-1.5 text-xs font-medium leading-5 text-[#B91C1C]">
                {notice}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Tier 3: Support Zones */}
      <ZoneBlock title="支撑" zones={supportZones} editedAt={supportAt} close={close} />
    </div>
  );
}

function ZoneBlock({
  title,
  zones,
  editedAt,
  close,
}: {
  title: Side;
  zones: PlacedZone[];
  editedAt?: string;
  close?: string;
}) {
  const edited = editedAt ? usEasternStamp(editedAt) : "";
  const price = parseNumeric(close);
  const hasPrice = Boolean(close?.trim()) && Number.isFinite(price);
  const isSupport = title === "支撑";
  const accentHex = isSupport ? "#10B981" : "#EF4444";
  const accentText = isSupport ? "text-[#047857]" : "text-[#B91C1C]";

  return (
    <section>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: accentHex }} />
          <h3 className={`text-xs font-bold tracking-wide ${accentText}`}>{title}区间</h3>
          <span className="rounded-full bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums text-[#475569]">
            {zones.length}
          </span>
        </div>
        {edited ? (
          <span className="text-[11px] tabular-nums text-[#94A3B8]">更新 {edited}</span>
        ) : null}
      </div>

      {zones.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-center text-xs text-[#94A3B8]">
          暂无{title}区间
        </div>
      ) : null}

      <ul className="space-y-2">
        {zones.map((zone) => {
          const low = Number(zone.low);
          const high = Number(zone.high);
          const span = high - low || 1;
          const pct = hasPrice ? ((price - low) / span) * 100 : -1;
          const inRange = hasPrice && pct >= 0 && pct <= 100;
          const clampPct = Math.max(0, Math.min(100, pct));
          const barFill = isSupport ? "#10B981" : "#D97706";
          const barTrack = isSupport ? "rgba(16, 185, 129, 0.16)" : "rgba(217, 119, 6, 0.16)";
          const dotHalo = isSupport ? "rgba(16, 185, 129, 0.28)" : "rgba(217, 119, 6, 0.28)";
          const dist = hasPrice ? distanceBadge(zone, price) : null;

          return (
            <li
              key={`${title}-${zone.low}-${zone.high}-${zone.note}`}
              style={
                zone.current
                  ? { background: "linear-gradient(135deg, #FFFBEB 0%, #FFFFFF 100%)" }
                  : undefined
              }
              className={`relative overflow-hidden rounded-xl py-2.5 pr-3.5 pl-4 transition-colors duration-200 motion-reduce:transition-none ${
                zone.current
                  ? "border-[1.5px] border-[#FCD34D] shadow-[0_4px_14px_-4px_rgba(217,119,6,0.16)]"
                  : "border border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
              }`}
            >
              {/* Left 3px Rounded Semantic Vertical Rail */}
              <span
                className="absolute top-2 bottom-2 left-1 w-[3px] rounded-full"
                style={{
                  background: zone.current ? (isSupport ? "#10B981" : "#F59E0B") : accentHex,
                }}
              />

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="min-w-[7.2rem] text-[20px] font-bold tabular-nums tracking-tight leading-tight text-[#0F172A] sm:text-[21px]">
                  {zone.low}–{zone.high}
                </span>
                <StrengthMark strength={zone.strength} />
                {isRightBreak(zone.note) ? (
                  <span className="rounded-full bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold leading-none text-white">
                    右侧
                  </span>
                ) : null}
                {zone.note ? (
                  <span className="text-xs font-semibold text-[#1E40AF]">{zone.note}</span>
                ) : null}

                {zone.current ? (
                  <span className="ml-auto rounded-full border border-[#FDE68A] bg-[#FEF3C7]/85 px-2.5 py-0.5 text-xs font-bold text-[#92400E]">
                    当前区间
                  </span>
                ) : dist ? (
                  <span
                    className={`ml-auto rounded-full border px-2.5 py-0.5 text-[14px] font-bold leading-tight tabular-nums sm:text-[15px] ${dist.tone}`}
                  >
                    {dist.text}
                  </span>
                ) : null}
              </div>

              {/* Refined Slim Progress Bar inside Active Zone */}
              {zone.current && hasPrice ? (
                <div className="mt-2 rounded-lg border border-[#FDE68A]/55 bg-white/80 px-2.5 py-1.5">
                  <div className="relative h-1.5 w-full rounded-full" style={{ background: barTrack }}>
                    <div
                      className="absolute inset-y-0 left-0 rounded-full transition-all duration-300 motion-reduce:transition-none"
                      style={{ width: `${clampPct}%`, background: barFill, opacity: 0.85 }}
                    />
                    <span
                      className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white transition-all duration-300 motion-reduce:transition-none"
                      style={{
                        left: `${clampPct}%`,
                        background: barFill,
                        boxShadow: `0 0 0 2px ${dotHalo}`,
                      }}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums leading-none text-[#64748B]">
                    <span>下沿 {zone.low}</span>
                    <span className="font-bold" style={{ color: isSupport ? "#047857" : "#B45309" }}>
                      现价 {price.toFixed(2)}
                      {inRange
                        ? ` · 位于区间 ${Math.round(pct)}%`
                        : price < low
                          ? " · 低于区间"
                          : " · 高于区间"}
                    </span>
                    <span>上沿 {zone.high}</span>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StrengthMark({ strength }: { strength: Zone["strength"] }) {
  const tone =
    strength === "超强"
      ? "bg-[#DC2626] text-white"
      : strength === "强"
        ? "bg-[#FEE2E2] text-[#B91C1C]"
        : strength === "中"
          ? "bg-[#FEF3C7] text-[#92400E]"
          : strength === "小"
            ? "bg-[#DCFCE7] text-[#047857]"
            : "";
  if (!tone) return null;
  return (
    <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none ${tone}`}>
      {strength}
    </span>
  );
}
