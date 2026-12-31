// Compile alongside dates.ts with the same CommonJS test setup as tests/finance.sh.
import assert from "node:assert/strict";
import test from "node:test";
import { monthDays, monthStart, journeyActivity } from "../src/lib/journey.js";
import { getDateKey } from "../src/lib/dates.js";

test("January back to December, then forward to January", () => {
  const december = monthStart(new Date(2026, 0, 31), -1);
  assert.equal(getDateKey(december), "2025-12-01");
  assert.equal(getDateKey(monthStart(december, 1)), "2026-01-01");
  assert.equal(monthDays(december).at(-1), "2025-12-31");
});

test("end-of-month navigation never skips February", () => {
  for (const year of [2024, 2025]) {
    const feb = monthStart(new Date(year, 2, 31), -1);
    const dates = monthDays(feb);
    assert.equal(dates[0], year + "-02-01");
    assert.equal(dates.length, year === 2024 ? 29 : 28);
    assert.equal(getDateKey(monthStart(feb, 1)), year + "-03-01");
  }
});

test("rolling 28 days count distinct dates and keep older logs for browsing", () => {
  const { days, active, totals, start } = journeyActivity(
    [{ date: "2025-12-31", count: 3 }],
    [
      { date: "2025-12-04", types: ["walking"] },
      { date: "2025-12-05", types: ["strength"] },
      { date: "2025-12-31", types: ["strength", "strength", "walking"] },
      { date: "2026-01-01", types: ["walking"] },
      { date: "2026-01-02", types: ["walking"] },
    ],
    new Date(2026, 0, 1),
  );
  assert.equal(getDateKey(start), "2025-12-05");
  assert.equal(active, 3);
  assert.equal(totals.get("walking"), 2);
  assert.equal(totals.get("strength"), 2);
  assert.equal(totals.get("climbing"), 1);
  assert.equal(days.get("2025-12-31").size, 3);
  assert.ok(days.has("2025-12-04"));
  assert.ok(!days.has("2026-01-02"));
});
