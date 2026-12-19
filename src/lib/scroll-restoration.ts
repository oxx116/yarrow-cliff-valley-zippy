import { useEffect, useRef } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";

const SCROLL_PREFIX = "scroll_pos:";

type PendingRestore = {
  key: string;
  y: number;
  expiresAt: number;
};

let activeKey = "";
let internalNavDepth = 0;
let nextNavMode: "normal" | "pop" | "fresh" = "normal";
let lastReplaceKey = "";
let lastReplaceAt = 0;
let restoringUntil = 0;
let pendingRestore: PendingRestore | null = null;
const restoreListeners = new Set<() => void>();

function currentLocationKey(): string {
  if (typeof window === "undefined") return "";
  return `${window.location.pathname}${window.location.search}`;
}

export function saveScrollPositionForKey(key = currentLocationKey(), y?: number): void {
  if (typeof window === "undefined" || !key) return;
  if (Date.now() < restoringUntil) return;
  const scrollY = y ?? window.scrollY;
  if (!Number.isFinite(scrollY) || scrollY < 0) return;
  try {
    sessionStorage.setItem(`${SCROLL_PREFIX}${key}`, String(Math.round(scrollY)));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function readScrollPositionForKey(key = currentLocationKey()): number | null {
  if (typeof window === "undefined" || !key) return null;
  try {
    const raw = sessionStorage.getItem(`${SCROLL_PREFIX}${key}`);
    if (raw == null) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

/** Call when clicking top-level navbar links so the destination always starts at top (0). */
export function markFreshNavigation(): void {
  nextNavMode = "fresh";
  pendingRestore = null;
}

/** Call right before programmatic history.back() so the target restores its saved scrollY. */
export function markBackNavigation(): void {
  saveScrollPositionForKey();
  nextNavMode = "pop";
}

/** True when the user arrived via an in-app route transition or same-origin referrer. */
export function canGoBackInApp(): boolean {
  if (typeof window === "undefined") return false;
  if (internalNavDepth > 0) return true;
  if (window.history.length <= 1) return false;
  try {
    if (!document.referrer) return false;
    return new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

/** Read a single URL query parameter safely (SSR-compatible). */
export function readSearchParam(name: string): string {
  if (typeof window === "undefined") return "";
  try {
    return new URLSearchParams(window.location.search).get(name) ?? "";
  } catch {
    return "";
  }
}

/**
 * Update URL query parameters in-place via `history.replaceState` without polluting
 * browser history or losing TanStack Router's internal history state.
 * Also migrates the saved scroll key to the new `pathname + search`.
 */
export function replaceUrlSearch(updates: Record<string, string | null | undefined>): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(updates)) {
    const trimmed = v == null ? "" : String(v).trim();
    if (!trimmed) params.delete(k);
    else params.set(k, trimmed);
  }
  const nextSearch = params.toString();
  const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl === currentUrl) return;

  const nextKey = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`;
  lastReplaceKey = nextKey;
  lastReplaceAt = Date.now();
  window.history.replaceState(window.history.state, "", nextUrl);
  activeKey = nextKey;
  saveScrollPositionForKey(nextKey, window.scrollY);
}

function performRestoreTo(targetY: number, maxFrames = 10) {
  if (typeof window === "undefined") return;
  restoringUntil = Date.now() + 350;
  let attempts = 0;

  const tick = () => {
    attempts += 1;
    const maxScrollable = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });

    if (maxScrollable >= targetY - 12 || attempts >= maxFrames) {
      return;
    }
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(() => {
    requestAnimationFrame(tick);
  });
}

function triggerPendingRestoreIfMatching(forceConsume = false): boolean {
  if (typeof window === "undefined" || !pendingRestore) return false;
  const nowKey = currentLocationKey();
  if (Date.now() > pendingRestore.expiresAt || pendingRestore.key !== nowKey) {
    if (Date.now() > pendingRestore.expiresAt) pendingRestore = null;
    return false;
  }
  const targetY = pendingRestore.y;
  const maxScrollable = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  if (forceConsume || maxScrollable >= targetY - 12) {
    performRestoreTo(targetY, forceConsume ? 8 : 3);
    if (forceConsume || maxScrollable >= targetY - 12) {
      pendingRestore = null;
    }
    return true;
  }
  return false;
}

/**
 * Mount once in `__root.tsx`. Tracks SPA route transitions, saves debounced scrollY
 * per `pathname + search` in `sessionStorage`, restores scroll on back/forward,
 * and scrolls to top on fresh forward or top-navbar navigation.
 */
export function GlobalScrollRestoration() {
  const router = useRouter();
  const locationKey = useRouterState({
    select: (state) => `${state.location.pathname}${state.location.searchStr ?? ""}`,
  });
  const prevKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    activeKey = currentLocationKey();

    let scrollTimer: number | null = null;
    const onScroll = () => {
      if (Date.now() < restoringUntil) return;
      if (scrollTimer != null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        saveScrollPositionForKey(currentLocationKey());
      }, 100);
    };

    const onPopState = () => {
      nextNavMode = "pop";
    };

    const onBeforeUnload = () => {
      saveScrollPositionForKey(currentLocationKey());
    };

    const onCaptureClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (anchor && anchor.href && !anchor.getAttribute("href")?.startsWith("#")) {
        saveScrollPositionForKey(currentLocationKey());
      }
    };

    const unsubBeforeLoad = router.subscribe("onBeforeLoad", () => {
      if (activeKey && nextNavMode !== "pop") {
        saveScrollPositionForKey(activeKey);
      }
    });

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onPopState);
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onCaptureClick, true);

    return () => {
      if (scrollTimer != null) window.clearTimeout(scrollTimer);
      unsubBeforeLoad();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onCaptureClick, true);
    };
  }, [router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = currentLocationKey() || locationKey;
    const prevKey = prevKeyRef.current;

    // In-place query param updates (e.g. expanding a month accordion, typing in search/filter)
    // must NEVER jump the viewport back to top or pollute back-navigation depth.
    if (key === lastReplaceKey && Date.now() - lastReplaceAt < 1500) {
      lastReplaceKey = "";
      prevKeyRef.current = key;
      activeKey = key;
      return;
    }

    const mode = nextNavMode;
    nextNavMode = "normal";

    if (prevKey !== null && prevKey !== key) {
      if (mode === "pop") {
        internalNavDepth = Math.max(0, internalNavDepth - 1);
      } else {
        internalNavDepth += 1;
      }
    }
    prevKeyRef.current = key;
    activeKey = key;

    if (mode === "fresh") {
      pendingRestore = null;
      restoringUntil = Date.now() + 200;
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      return;
    }

    if (mode === "pop") {
      const savedY = readScrollPositionForKey(key);
      if (savedY != null && savedY > 0) {
        pendingRestore = { key, y: savedY, expiresAt: Date.now() + 4500 };
        // Attempt immediate restore (handles cached/synchronous content)
        triggerPendingRestoreIfMatching(false);
        // Notify mounted page-level useScrollRestore(ready) hooks
        for (const listener of restoreListeners) listener();
        return;
      }
      pendingRestore = null;
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      return;
    }

    // Normal forward push to a new page (when not initial load)
    if (prevKey !== null && prevKey !== key) {
      pendingRestore = null;
      restoringUntil = Date.now() + 180;
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [locationKey]);

  return null;
}

/**
 * Call inside any async list page (e.g. `useScrollRestore(notes !== null && posts !== null)`).
 * Once `ready` becomes true, immediately restores any pending back-navigation scrollY.
 */
export function useScrollRestore(ready: boolean): void {
  const readyRef = useRef(ready);
  readyRef.current = ready;

  useEffect(() => {
    const attempt = () => {
      if (!readyRef.current) return;
      triggerPendingRestoreIfMatching(true);
    };
    if (ready) {
      attempt();
    }
    restoreListeners.add(attempt);
    return () => {
      restoreListeners.delete(attempt);
    };
  }, [ready]);
}

/**
 * Smart SPA back button hook: uses `window.history.back()` when the user navigated from
 * inside our app (triggering exact Tab + scroll restoration), and falls back to SPA
 * router navigation to `fallbackTo` (never full-page reload) when opened via direct link.
 */
export function useSmartBack(fallbackPath: string) {
  const router = useRouter();

  return () => {
    if (canGoBackInApp()) {
      markBackNavigation();
      window.history.back();
      return;
    }
    markFreshNavigation();
    router.history.push(fallbackPath);
  };
}
