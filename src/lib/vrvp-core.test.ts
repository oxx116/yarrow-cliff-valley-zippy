import assert from "node:assert/strict";
import test from "node:test";
import type { DualMaBar } from "./dual-ma-core.ts";
import { computeVisibleVrvp, DEFAULT_VRVP_OPTIONS, VRVP_COLORS } from "./vrvp-core.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const BASE_TS = Date.parse("2026-10-01T14:30:00Z");

function makeBar(dayOffset: number, o: number, h: number, l: number, c: number, v: number): DualMaBar {
  const t = BASE_TS + dayOffset * DAY_MS;
  const label = new Date(t).toISOString().slice(0, 10);
  return { t, time: label, label, o, h, l, c, v };
}

test("VRVP 按价格重叠比例分配买/卖成交量并准确计算 POC 与 70% Value Area", () => {
  const bars: DualMaBar[] = [
    makeBar(0, 100, 110, 100, 108, 1000), // up bar spanning 100..110 (100/unit)
    makeBar(1, 105, 106, 104, 104, 5000), // heavy down bar concentrated at 104..106
    makeBar(2, 104, 106, 104, 106, 4000), // heavy up bar concentrated at 104..106
  ];

  const profile = computeVisibleVrvp(bars, "1d", 0, 2, { rowSizeInput: 10, vaPct: 70 });
  assert.ok(profile);
  assert.equal(profile.numRows, 10);
  assert.equal(profile.rangeLow, 100);
  assert.equal(profile.rangeHigh, 110);
  assert.ok(Math.abs(profile.totalVol - 10_000) < 1e-6);

  // Rows 4 (104..105) and 5 (105..106) both hold 4600 volume; tie-break picks closer to midRow(4.5), first reached row 4
  assert.ok(profile.pocIdx === 4 || profile.pocIdx === 5);
  assert.ok(profile.pocPrice >= 104 && profile.pocPrice <= 106);

  // Value Area must capture >= 70% of total volume (7000) within rows [4, 5] (4600+4600=9200 >= 7000)
  assert.equal(profile.vaLowIdx, 4);
  assert.equal(profile.vaHighIdx, 5);
  assert.equal(profile.valPrice, 104);
  assert.equal(profile.vahPrice, 106);
  assert.equal(profile.rows[4].inVa, true);
  assert.equal(profile.rows[5].inVa, true);
  assert.equal(profile.rows[0].inVa, false);
  assert.equal(profile.rows[9].inVa, false);

  // Check Up/Down split inside row 4 (104..105): 100 from bar0(up) + 2500 from bar1(down) + 2000 from bar2(up)
  assert.ok(Math.abs(profile.rows[4].upVol - 2100) < 1e-6);
  assert.ok(Math.abs(profile.rows[4].downVol - 2500) < 1e-6);
});

test("VRVP 自动使用低周期 K 线细分，并对超出低周期覆盖的历史区间平滑回退", () => {
  const dailyBars: DualMaBar[] = [
    makeBar(0, 100, 110, 100, 110, 1000), // outside LTF coverage -> falls back to daily bar
    makeBar(1, 100, 110, 100, 105, 9000), // covered by 2 hourly bars below
  ];

  const ltfHourly: DualMaBar[] = [
    { t: BASE_TS + DAY_MS + 0 * 3600_000, time: 1, label: "10:30", o: 100, h: 102, l: 100, c: 102, v: 8000 }, // huge volume near 100..102
    { t: BASE_TS + DAY_MS + 1 * 3600_000, time: 2, label: "11:30", o: 102, h: 110, l: 102, c: 105, v: 1000 },
  ];

  const profile = computeVisibleVrvp(dailyBars, "1d", 0, 1, { rowSizeInput: 10, vaPct: 70 }, ltfHourly);
  assert.ok(profile);
  assert.equal(profile.usedLtf, true);
  assert.ok(Math.abs(profile.totalVol - 10_000) < 1e-6);
  // Thanks to LTF subdivision, POC is concentrated in 100..102 instead of spread evenly across 100..110!
  assert.ok(profile.pocPrice >= 100 && profile.pocPrice <= 102);
});

test("VRVP 极简默认参数（160行、Total、宽度38%、Row Gap 13%、上限400/240、极简配色）", () => {
  assert.equal(DEFAULT_VRVP_OPTIONS.rowSizeInput, 160);
  assert.equal(DEFAULT_VRVP_OPTIONS.volMode, "Total");
  assert.equal(DEFAULT_VRVP_OPTIONS.widthPct, 38);
  assert.equal(DEFAULT_VRVP_OPTIONS.rowPadPct, 13.0);
  assert.equal(DEFAULT_VRVP_OPTIONS.showPoc, false);
  assert.equal(VRVP_COLORS.vaUp, "rgba(38, 166, 154, 0.30)");
  assert.equal(VRVP_COLORS.outUp, "rgba(135, 139, 148, 0.25)");

  const bars: DualMaBar[] = [
    makeBar(0, 100, 150, 100, 140, 1000),
    makeBar(1, 140, 150, 110, 120, 1000),
  ];
  // Total mode allows up to 400 rows; Up/Down mode caps at 240 rows
  assert.equal(computeVisibleVrvp(bars, "1d", 0, 1, { volMode: "Total", rowSizeInput: 500 })?.numRows, 400);
  assert.equal(computeVisibleVrvp(bars, "1d", 0, 1, { volMode: "Up/Down", rowSizeInput: 500 })?.numRows, 240);
});
