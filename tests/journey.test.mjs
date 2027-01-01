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

test("switching months counts distinct days per activity and excludes future logs", () => {
  const today = new Date(2026, 0, 1);
  const summary = offset => journeyActivity(
    [{ date: "2025-12-31", count: 3 }],
    [
      { date: "2025-12-01", types: ["walking"] },
      { date: "2025-12-31", types: ["strength", "strength", "walking"] },
      { date: "2026-01-01", types: ["walking"] },
      { date: "2026-01-02", types: ["walking"] },
    ],
    monthStart(today, offset),
    today,
  );
  const december = summary(-1);
  assert.equal(december.active, 2);
  assert.equal(december.totals.get("walking"), 2);
  assert.equal(december.totals.get("strength"), 1);
  assert.equal(december.totals.get("climbing"), 1);
  assert.equal(december.days.get("2025-12-31").size, 3);
  const january = summary(0);
  assert.equal(january.active, 1);
  assert.deepEqual([...january.totals], [["walking", 1]]);
  assert.equal(summary(-2).active, 0);
});

test("stretching counts once per day even alongside other activities", () => {
  const today = new Date(2027, 0, 3);
  const { totals, active } = journeyActivity([], [
    { date: "2027-01-01", types: ["stretching", "strength"] },
    { date: "2027-01-01", types: ["stretching"] },
    { date: "2027-01-02", types: ["stretching"] },
  ], monthStart(today), today);
  assert.equal(totals.get("stretching"), 2);
  assert.equal(totals.get("strength"), 1);
  assert.equal(active, 2);
});
