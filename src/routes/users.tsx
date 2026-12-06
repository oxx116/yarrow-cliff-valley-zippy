import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  batchMembers,
  createMember,
  listGlobalStockClicks,
  listMembers,
  listStockClicks,
  resetMemberPassword,
  setMemberAccess,
  type GlobalStockStat,
  type Member,
  type StockClick,
} from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getAdminStatus } from "@/lib/levels";
import { readSearchParam, replaceUrlSearch, useScrollRestore } from "@/lib/scroll-restoration";
import { RequireAccess } from "@/components/require-access";
import { ProviderMark } from "@/components/provider-mark";
import { TickerLogo } from "@/components/ticker-logo";

export const Route = createFileRoute("/users")({ component: UsersPage });

type Filter = "全部" | "可访问" | "已到期" | "已停用" | "管理员";

function statusOf(member: Member) {
  if (member.isAdmin) return "管理员";
  if (member.disabled) return "已停用";
  if (member.active) return "可访问";
  return "已到期";
}

function UsersPage() {
  const { user, isPending } = useCurrentUserState();
  const [admin, setAdmin] = useState(false);
  const [ready, setReady] = useState(false);
  const [rows, setRows] = useState<Member[]>([]);
  const [globalStocks, setGlobalStocks] = useState<GlobalStockStat[]>([]);
  const [stocksOpen, setStocksOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"ok" | "bad">("bad");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [days, setDays] = useState("30");
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState(() => readSearchParam("q"));
  const [filter, setFilter] = useState<Filter>(() => {
    const raw = readSearchParam("filter");
    return raw === "可访问" || raw === "已到期" || raw === "已停用" || raw === "管理员" ? raw : "全部";
  });
  const [focusId, setFocusId] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [batchDays, setBatchDays] = useState("30");
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);

  useScrollRestore(ready && (!admin || rows.length > 0));

  useEffect(() => {
    replaceUrlSearch({
      filter: filter !== "全部" ? filter : null,
      q: query.trim() || null,
    });
  }, [filter, query]);

  async function load() {
    const [memberRows, stockRows] = await Promise.all([
      listMembers(),
      listGlobalStockClicks().catch(() => [] as GlobalStockStat[]),
    ]);
    setRows(memberRows);
    setGlobalStocks(stockRows);
  }

  useEffect(() => {
    if (!user) return;
    let alive = true;
    getAdminStatus()
      .then(async (status) => {
        if (!alive) return;
        setAdmin(status.isAdmin);
        setReady(true);
        if (status.isAdmin) await load();
        else window.location.replace("/");
      })
      .catch(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [user]);

  useEffect(() => {
    if (!focusId) return;
    detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focusId]);

  const counts = useMemo(() => {
    return {
      全部: rows.length,
      可访问: rows.filter((member) => !member.isAdmin && member.active && !member.disabled).length,
      已到期: rows.filter((member) => !member.isAdmin && !member.disabled && !member.active).length,
      已停用: rows.filter((member) => member.disabled).length,
      管理员: rows.filter((member) => member.isAdmin).length,
    };
  }, [rows]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((member) => {
      const status = statusOf(member);
      if (filter !== "全部" && status !== filter) return false;
      if (!needle) return true;
      return member.name.toLowerCase().includes(needle) || member.email.toLowerCase().includes(needle);
    });
  }, [rows, query, filter]);

  function findUser(event: FormEvent) {
    event.preventDefault();
    const needle = query.trim().toLowerCase();
    if (!needle) {
      setFocusId(null);
      setMessage("");
      return;
    }
    const exact = rows.find((member) => member.name.toLowerCase() === needle || member.email.toLowerCase() === needle);
    const fuzzy = rows.filter(
      (member) => member.name.toLowerCase().includes(needle) || member.email.toLowerCase().includes(needle),
    );
    const hit = exact ?? (fuzzy.length === 1 ? fuzzy[0] : null);
    if (!hit) {
      setFocusId(null);
      setTone("bad");
      setMessage(fuzzy.length > 1 ? "有多个用户名匹配，请输入更完整的用户名。" : "没有这个用户名。");
      return;
    }
    setMessage("");
    setFocusId(hit.id);
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setAdding(true);
    try {
      await createMember({ data: { email, password, days } });
      setEmail("");
      setPassword("");
      setDays("30");
      setTone("ok");
      setMessage("已添加用户。");
      await load();
    } catch (cause) {
      setTone("bad");
      setMessage(cause instanceof Error ? cause.message : "没有添加");
    } finally {
      setAdding(false);
    }
  }

  async function run(task: () => Promise<unknown>, ok = "") {
    setMessage("");
    try {
      await task();
      setPicked([]);
      setConfirmIds(null);
      if (ok) {
        setTone("ok");
        setMessage(ok);
      }
      await load();
      return true;
    } catch (cause) {
      setTone("bad");
      setMessage(cause instanceof Error ? cause.message : "没有完成");
      return false;
    }
  }

  if (isPending || (user && !ready)) {
    return (
      <main className="mx-auto max-w-[1120px] px-5 py-14 md:px-6">
        <div className="h-10 w-40 rounded-full bg-surface" />
      </main>
    );
  }
  if (!user) return <RedirectToSignIn />;

  const selectable = shown.filter((member) => !member.isAdmin);
  const focus = rows.find((member) => member.id === focusId) ?? null;

  function toggle(id: string) {
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function batch(action: "disable" | "enable" | "renew" | "delete", ids = picked) {
    const ok =
      action === "delete"
        ? `已删除 ${ids.length} 个账户`
        : action === "disable"
          ? `已停用 ${ids.length} 个账户`
          : action === "enable"
            ? `已恢复 ${ids.length} 个账户`
            : `已续期 ${ids.length} 个账户`;
    await run(() => batchMembers({ data: { userIds: ids, action, days: action === "renew" ? batchDays : undefined } }), ok);
    if (action === "delete") setFocusId(null);
  }

  const inputClass =
    "h-10 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#0F172A]/45 focus:bg-white focus:outline-none";

  return (
    <RequireAccess>
      <main className="mx-auto max-w-[1120px] px-5 py-10 md:px-6 md:py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-[#0F172A] md:text-4xl">用户管理</h1>
            <p className="mt-1.5 text-xs leading-5 text-[#64748B] sm:text-sm">
              用 Google 或 X 注册的会在名称旁标注来源；密码已加密不可查看，仅支持重设。
            </p>
          </div>
        </div>

        {!admin ? <p className="mt-8 text-sm text-muted">只有管理员可以管理用户。</p> : null}

        {admin ? (
          <>
            {/* 6-Column Stat Row: 5 Status Filters + 6th Global Watched Stocks Stat */}
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {(Object.keys(counts) as Filter[]).map((item) => {
                const active = filter === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setFilter(item);
                      setFocusId(null);
                      setPicked([]);
                    }}
                    className={`rounded-2xl border px-4 py-3 text-left outline-none transition-all focus:outline-none ${
                      active
                        ? "border-[#0F172A] bg-[#0F172A] text-white shadow-xs"
                        : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#CBD5E1]"
                    }`}
                  >
                    <span className={`block text-xs font-medium ${active ? "text-white/75" : "text-[#64748B]"}`}>
                      {item}
                    </span>
                    <span className="mt-1 block text-2xl font-bold tabular-nums leading-none">
                      {counts[item]}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setStocksOpen((open) => !open)}
                className={`rounded-2xl border px-4 py-3 text-left outline-none transition-all focus:outline-none ${
                  stocksOpen
                    ? "border-[#15803D]/60 bg-[#F0FDF4] text-[#0F172A]"
                    : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#CBD5E1]"
                }`}
              >
                <span className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  <span>关注标的</span>
                  <span className="text-[10px]">{stocksOpen ? "▲" : "▼"}</span>
                </span>
                <span className="mt-1 block text-2xl font-bold tabular-nums leading-none text-[#15803D]">
                  {globalStocks.length}
                </span>
              </button>
            </div>

            {/* Global Popular Watched Stocks Drawer (Horizontal Multi-Column Capsule Flow) */}
            {stocksOpen ? (
              <section className="mt-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-3.5 w-1 rounded-full bg-[#15803D]" />
                    <h2 className="text-xs font-bold tracking-wide text-[#0F172A]">全站关注标的排行</h2>
                    <span className="text-[11px] tabular-nums text-[#64748B]">
                      共 {globalStocks.length} 只
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStocksOpen(false)}
                    className="rounded-lg px-2 py-0.5 text-xs font-medium text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                  >
                    收起
                  </button>
                </div>

                {globalStocks.length === 0 ? (
                  <p className="py-3 text-xs text-[#94A3B8]">暂无用户关注记录</p>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {globalStocks.map((item) => (
                      <span
                        key={item.ticker}
                        title={`${item.ticker} · ${item.users} 人关注 · 累计 ${item.hits} 次查看`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#0F172A]"
                      >
                        <TickerLogo ticker={item.ticker} size="sm" />
                        <span className="tracking-tight">{item.ticker}</span>
                        <span className="text-[#CBD5E1]">·</span>
                        <span className="font-bold tabular-nums text-[#15803D]">{item.users}人</span>
                      </span>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {/* Compact Add User Form (Clean Neutral Inputs, No Browser Blue Focus) */}
            <form
              onSubmit={add}
              className="mt-4 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#0F172A]">添加用户</p>
                <p className="text-xs text-[#64748B]">默认 30 天，天数是从今天起可访问的时长</p>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6.5rem_auto]">
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={email}
                  placeholder="邮箱地址"
                  onChange={(event) => setEmail(event.target.value)}
                  className={inputClass}
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  placeholder="初始密码（至少 8 位）"
                  onChange={(event) => setPassword(event.target.value)}
                  className={inputClass}
                />
                <input
                  inputMode="numeric"
                  value={days}
                  aria-label="访问天数"
                  placeholder="天数"
                  onChange={(event) => setDays(event.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
                <button
                  type="submit"
                  disabled={adding}
                  className="h-10 shrink-0 rounded-xl bg-[#0F172A] px-5 text-sm font-medium text-white outline-none transition-opacity hover:opacity-90 focus:outline-none disabled:opacity-55"
                >
                  {adding ? "添加中…" : "添加用户"}
                </button>
              </div>
            </form>

            {message ? (
              <p className={`mt-3 text-sm font-medium ${tone === "ok" ? "text-[#15803D]" : "text-bad"}`}>
                {message}
              </p>
            ) : null}

            {/* Search + Bulk Bar */}
            <form onSubmit={findUser} className="mt-4 flex gap-2.5">
              <input
                value={query}
                placeholder="输入用户名或邮箱，边输边筛…"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setFocusId(null);
                  setMessage("");
                }}
                className="h-10 min-w-0 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm text-[#0F172A] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#0F172A]/45 focus:outline-none"
              />
              <button
                type="submit"
                className="h-10 shrink-0 rounded-xl bg-[#0F172A] px-5 text-sm font-medium text-white outline-none transition-opacity hover:opacity-90 focus:outline-none"
              >
                打开
              </button>
            </form>

            {focus ? (
              <div ref={detailRef} className="mt-4 scroll-mt-24">
                <button
                  type="button"
                  className="mb-2.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
                  onClick={() => setFocusId(null)}
                >
                  ← 返回列表
                </button>
                <MemberCard
                  member={focus}
                  picked={false}
                  open
                  onToggle={() => undefined}
                  onRun={run}
                  onDelete={() => setConfirmIds([focus.id])}
                />
              </div>
            ) : (
              <>
                <div className="mt-3.5 flex flex-wrap items-center gap-3 px-1 text-xs">
                  <button
                    type="button"
                    className="font-medium text-[#64748B] hover:text-[#0F172A]"
                    onClick={() =>
                      setPicked(picked.length === selectable.length ? [] : selectable.map((member) => member.id))
                    }
                  >
                    {picked.length === selectable.length && selectable.length > 0 ? "取消全选" : "全选"}
                  </button>
                  {picked.length > 0 ? (
                    <span className="font-medium text-[#0F172A]">已选 {picked.length} 人</span>
                  ) : null}
                  <span className="ml-auto tabular-nums text-[#64748B]">
                    显示 {shown.length} / 共 {rows.length} 人
                  </span>
                </div>

                {picked.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-2xs">
                    <button
                      type="button"
                      className="h-8 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-medium text-[#334155] hover:bg-white"
                      onClick={() => void batch("disable")}
                    >
                      批量停用
                    </button>
                    <button
                      type="button"
                      className="h-8 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-medium text-[#334155] hover:bg-white"
                      onClick={() => void batch("enable")}
                    >
                      批量恢复
                    </button>
                    <div className="flex items-center gap-1.5">
                      <input
                        value={batchDays}
                        inputMode="numeric"
                        aria-label="批量续期天数"
                        onChange={(event) => setBatchDays(event.target.value)}
                        className="h-8 w-16 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs tabular-nums outline-none focus:border-[#0F172A]/45 focus:bg-white"
                      />
                      <span className="text-xs text-[#64748B]">天后到期</span>
                      <button
                        type="button"
                        className="h-8 rounded-lg bg-[#0F172A] px-3 text-xs font-medium text-white"
                        onClick={() => void batch("renew")}
                      >
                        保存
                      </button>
                    </div>
                    <button
                      type="button"
                      className="ml-auto h-8 rounded-lg px-3 text-xs font-medium text-bad hover:bg-red-50"
                      onClick={() => setConfirmIds(picked)}
                    >
                      批量删除
                    </button>
                  </div>
                ) : null}

                {/* Horizontal Compact 3-Section User Row Cards */}
                <div className="mt-3 space-y-2">
                  {shown.map((member) => (
                    <MemberCard
                      key={member.id}
                      member={member}
                      picked={picked.includes(member.id)}
                      onToggle={() => toggle(member.id)}
                      onRun={run}
                      onDelete={() => setConfirmIds([member.id])}
                    />
                  ))}
                  {shown.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted">没有符合条件的用户。</p>
                  ) : null}
                </div>
              </>
            )}

            {confirmIds ? (
              <div className="fixed inset-0 z-50 grid place-items-end bg-black/30 p-4 sm:place-items-center">
                <div className="w-full max-w-sm rounded-3xl border border-[#E2E8F0] bg-white px-5 py-5 shadow-xl">
                  <p className="text-base font-semibold text-[#0F172A]">确认删除</p>
                  <p className="mt-2 text-sm leading-6 text-[#64748B]">
                    这 {confirmIds.length} 个账户删除后不能恢复。
                  </p>
                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      className="h-9 rounded-full px-4 text-sm text-[#64748B] hover:text-[#0F172A]"
                      onClick={() => setConfirmIds(null)}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      className="h-9 rounded-full bg-bad px-4 text-sm font-medium text-white"
                      onClick={() => void batch("delete", confirmIds)}
                    >
                      确认删除
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </main>
    </RequireAccess>
  );
}

function MemberCard({
  member,
  picked,
  open = false,
  onToggle,
  onRun,
  onDelete,
}: {
  member: Member;
  picked: boolean;
  open?: boolean;
  onToggle: () => void;
  onRun: (task: () => Promise<unknown>, ok?: string) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [days, setDays] = useState("30");
  const [password, setPassword] = useState("");
  const [manage, setManage] = useState(open);
  const [clicksOpen, setClicksOpen] = useState(false);
  const [clicks, setClicks] = useState<StockClick[] | null>(null);
  const state = statusOf(member);
  const label = member.name && member.name !== member.email ? member.name : member.email;
  const stockCount = clicks ? clicks.length : member.stockCount;

  const chip =
    state === "管理员"
      ? "bg-[#0F172A] text-white"
      : state === "可访问"
        ? "bg-[#ECFDF5] text-[#047857]"
        : state === "已停用"
          ? "bg-[#F1F5F9] text-[#64748B]"
          : "bg-[#FEF2F2] text-[#DC2626]";

  return (
    <article
      className={`rounded-2xl border bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors ${
        picked ? "border-[#0F172A]/40 bg-[#FAFBFD]" : "border-[#E2E8F0] hover:border-[#CBD5E1]"
      }`}
    >
      {/* Horizontal 3-Section Row: Identity | Dates & Status | Actions */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        {/* Left: Checkbox + Name + Login Provider Icons + Email */}
        <div className="flex min-w-0 items-center gap-3 lg:flex-[1.25]">
          {member.isAdmin ? (
            <span className="w-4 shrink-0" aria-hidden="true" />
          ) : (
            <input
              type="checkbox"
              checked={picked}
              onChange={onToggle}
              aria-label={`选择 ${member.email}`}
              className="size-4 shrink-0 accent-[#0F172A]"
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold text-[#0F172A]">{label}</span>
              {member.via.map((via) => (
                <ProviderMark key={via} via={via} />
              ))}
            </div>
            {label !== member.email ? (
              <p className="truncate text-xs text-[#64748B]">{member.email}</p>
            ) : null}
          </div>
        </div>

        {/* Middle: Created / Expiry Dates + Status Capsule */}
        <div className="flex flex-wrap items-center gap-2.5 pl-7 lg:flex-1 lg:justify-center lg:pl-0">
          <span className="text-xs tabular-nums text-[#64748B]">
            注册 {member.createdOn}
            {member.isAdmin
              ? " · 永久访问"
              : member.expiresOn
                ? ` · 到期 ${member.expiresOn}`
                : " · 暂无期限"}
          </span>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${chip}`}>
            {state}
          </span>
        </div>

        {/* Right: Watched Stocks (with count) + Manage Button */}
        <div className="flex shrink-0 items-center gap-2 pl-7 lg:pl-0">
          <button
            type="button"
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium outline-none transition-colors focus:outline-none ${
              clicksOpen
                ? "border-[#15803D]/50 bg-[#F0FDF4] text-[#15803D]"
                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#CBD5E1] hover:bg-white"
            }`}
            onClick={() => {
              if (clicksOpen) {
                setClicksOpen(false);
                return;
              }
              setClicksOpen(true);
              if (clicks == null) {
                void listStockClicks({ data: { userId: member.id } })
                  .then(setClicks)
                  .catch(() => setClicks([]));
              }
            }}
          >
            <span>关注的股票</span>
            <span className="tabular-nums opacity-75">· {stockCount}</span>
          </button>

          {member.isAdmin ? null : (
            <button
              type="button"
              className={`h-8 rounded-full border px-3 text-xs font-medium outline-none transition-colors focus:outline-none ${
                manage
                  ? "border-[#0F172A] bg-[#0F172A] text-white"
                  : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#0F172A]/40"
              }`}
              onClick={() => setManage((value) => !value)}
            >
              {manage ? "收起" : "管理"}
            </button>
          )}
        </div>
      </div>

      {/* Inline Compact Watched Stocks Capsule Strip (Inside the User Card) */}
      {clicksOpen ? (
        <div className="mt-2.5 border-t border-[#F1F5F9] pt-2.5 pl-7">
          {clicks == null ? (
            <p className="text-xs text-[#94A3B8]">读取关注的股票…</p>
          ) : clicks.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">暂无关注的股票记录</p>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {clicks.map((item) => (
                <span
                  key={item.ticker}
                  title={`${item.ticker} · 查看 ${item.hits} 次`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#0F172A]"
                >
                  <TickerLogo ticker={item.ticker} size="sm" />
                  <span>{item.ticker}</span>
                  <span className="text-[11px] font-medium tabular-nums text-[#64748B]">
                    {item.hits}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Inline Compact Manage Controls */}
      {manage && !member.isAdmin ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2.5 border-t border-[#F1F5F9] pt-2.5 pl-7">
          <button
            type="button"
            className="h-8 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-medium text-[#334155] hover:bg-white"
            onClick={() =>
              void onRun(
                () => setMemberAccess({ data: { userId: member.id, disabled: !member.disabled } }),
                member.disabled ? "已恢复访问" : "已停用",
              )
            }
          >
            {member.disabled ? "恢复访问" : "停用"}
          </button>

          <div className="flex items-center gap-1.5">
            <input
              value={days}
              inputMode="numeric"
              aria-label="访问天数"
              onChange={(event) => setDays(event.target.value)}
              className="h-8 w-16 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs tabular-nums outline-none focus:border-[#0F172A]/45 focus:bg-white"
            />
            <span className="text-xs text-[#64748B]">天后到期</span>
            <button
              type="button"
              className="h-8 rounded-lg bg-[#0F172A] px-3 text-xs font-medium text-white"
              onClick={() =>
                void onRun(() => setMemberAccess({ data: { userId: member.id, days } }), `已改为 ${days} 天后到期`)
              }
            >
              保存
            </button>
          </div>

          <span className="hidden h-4 w-px bg-[#E2E8F0] sm:inline-block" aria-hidden="true" />

          <div className="flex items-center gap-1.5">
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              placeholder="重设新密码"
              onChange={(event) => setPassword(event.target.value)}
              className="h-8 w-36 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs outline-none focus:border-[#0F172A]/45 focus:bg-white"
            />
            <button
              type="button"
              className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A] hover:border-[#0F172A]/40"
              onClick={() => {
                void onRun(() => resetMemberPassword({ data: { userId: member.id, password } }), "密码已修改").then(
                  (ok) => {
                    if (ok) setPassword("");
                  },
                );
              }}
            >
              修改密码
            </button>
          </div>

          <button
            type="button"
            className="ml-auto h-8 rounded-lg px-2.5 text-xs font-medium text-bad hover:bg-red-50"
            onClick={onDelete}
          >
            删除账户
          </button>
        </div>
      ) : null}
    </article>
  );
}
