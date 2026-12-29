import test from "node:test";
import assert from "node:assert/strict";
import {
  buildShortInterestLeaderboard,
  buildShortInterestPayload,
  parseYahooKeyStatsHtml,
  type FinraShortRow,
} from "./short-interest-core.ts";

test("parseYahooKeyStatsHtml extracts escaped Yahoo Key Statistics short interest fields", () => {
  const sampleHtml = `
    {\\"shortPercentOfFloat\\":{\\"raw\\":0.0255,\\"fmt\\":\\"2.55%\\"},
     \\"sharesPercentSharesOut\\":{\\"raw\\":0.0221,\\"fmt\\":\\"2.21%\\"},
     \\"sharesShort\\":{\\"raw\\":56445257,\\"fmt\\":\\"56.45M\\"},
     \\"sharesShortPriorMonth\\":{\\"raw\\":59889736,\\"fmt\\":\\"59.89M\\"},
     \\"shortRatio\\":{\\"raw\\":3.72,\\"fmt\\":\\"3.72\\"},
     \\"floatShares\\":{\\"raw\\":2211225371,\\"fmt\\":\\"2.21B\\"},
     \\"sharesOutstanding\\":{\\"raw\\":2214472367,\\"fmt\\":\\"2.21B\\"},
     \\"impliedSharesOutstanding\\":{\\"raw\\":2556241253,\\"fmt\\":\\"2.56B\\"},
     \\"dateShortInterest\\":{\\"raw\\":1797292800,\\"fmt\\":\\"2026-12-15\\"},
     \\"sharesShortPreviousMonthDate\\":{\\"raw\\":1794528000,\\"fmt\\":\\"2026-11-13\\"}}
  `;
  const snap = parseYahooKeyStatsHtml(sampleHtml);
  assert.equal(snap.shortPercentOfFloat, 0.0255);
  assert.equal(snap.sharesPercentSharesOut, 0.0221);
  assert.equal(snap.sharesShort, 56445257);
  assert.equal(snap.floatShares, 2211225371);
  assert.equal(snap.impliedSharesOutstanding, 2556241253);
  assert.equal(snap.shortRatio, 3.72);
  assert.equal(snap.dateShortInterest, "2026-12-15");
  assert.equal(snap.priorMonthDate, "2026-11-13");
});

test("buildShortInterestPayload calibrates to Yahoo ratios and adjusts pre-split FINRA shares", () => {
  const yahoo = {
    shortPercentOfFloat: 0.02,
    sharesPercentSharesOut: 0.018,
    sharesShort: 20_000_000,
    sharesShortPriorMonth: 19_000_000,
    shortRatio: 2.4,
    floatShares: 1_000_000_000,
    sharesOutstanding: 1_111_111_111,
    impliedSharesOutstanding: 1_111_111_111,
    dateShortInterest: "2026-01-15",
    priorMonthDate: "2025-12-15",
  };

  // Pre-split 3,800,000 shares * 5:1 split on 2025-12-18 = 19,000,000 post-split shares
  const finraRows: FinraShortRow[] = [
    {
      settlementDate: "2025-12-15",
      currentShortPositionQuantity: 3_800_000,
      daysToCoverQuantity: 2.1,
      changePercent: 1.5,
      stockSplitFlag: null,
    },
    {
      settlementDate: "2025-12-31",
      currentShortPositionQuantity: 19_500_000,
      daysToCoverQuantity: 2.2,
      changePercent: 2.6,
      stockSplitFlag: "S",
    },
    {
      settlementDate: "2026-01-15",
      currentShortPositionQuantity: 20_000_000,
      daysToCoverQuantity: 2.4,
      changePercent: 2.56,
      stockSplitFlag: null,
    },
  ];

  const payload = buildShortInterestPayload("NOW", yahoo, finraRows, [
    { date: "2025-12-18", factor: 5 },
  ]);

  assert.equal(payload.points.length, 3);
  assert.equal(payload.points[0].shortShares, 19_000_000);
  assert.equal(payload.points[0].shortPctFloat, 1.9);
  assert.equal(payload.points[0].shortPctOut, 1.71);
  assert.equal(payload.shortPctFloat, 2);
  assert.equal(payload.shortPctOut, 1.8);
  assert.equal(payload.shortPctFloatDelta, 0.05);
  assert.equal(payload.asOfDate, "2026-01-15");
});

test("buildShortInterestPayload falls back to Yahoo 2-point snapshot when FINRA returns empty", () => {
  const yahoo = {
    shortPercentOfFloat: 0.0255,
    sharesPercentSharesOut: 0.0221,
    sharesShort: 56_445_257,
    sharesShortPriorMonth: 59_889_736,
    shortRatio: 3.72,
    floatShares: 2_211_225_371,
    sharesOutstanding: 2_214_472_367,
    impliedSharesOutstanding: 2_556_241_253,
    dateShortInterest: "2026-12-15",
    priorMonthDate: "2026-11-13",
  };

  const payload = buildShortInterestPayload("META", yahoo, [], []);
  assert.equal(payload.points.length, 2);
  assert.equal(payload.points[0].date, "2026-11-13");
  assert.equal(payload.points[1].date, "2026-12-15");
  assert.equal(payload.shortPctFloat, 2.55);
  assert.equal(payload.shortPctOut, 2.21);
});

test("buildShortInterestLeaderboard sorts descending by shortPctFloat, excludes nulls, and caps at 50", () => {
  const rows = Array.from({ length: 60 }, (_, idx) => ({
    ticker: `T${String(idx + 1).padStart(2, "0")}`,
    name: `Company ${idx + 1}`,
    shortPctFloat: idx === 0 ? null : idx * 0.75,
    shortPctOut: idx * 0.5,
    sharesShort: idx * 100_000,
    daysToCover: 2.5,
    asOfDate: "2026-12-15",
  }));

  const lb = buildShortInterestLeaderboard(rows, 50);
  assert.equal(lb.items.length, 50);
  assert.equal(lb.items[0].rank, 1);
  assert.equal(lb.items[0].ticker, "T60");
  assert.equal(lb.items[0].shortPctFloat, 44.25);
  assert.equal(lb.items[49].rank, 50);
  assert.equal(lb.items[49].ticker, "T11");
  assert.ok(lb.items.every((it, i) => i === 0 || lb.items[i - 1].shortPctFloat >= it.shortPctFloat));
});
