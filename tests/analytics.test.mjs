import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { gripProgress } from "../src/lib/grip-progress.js";
import { GOAL_GRADE, colorMap } from "../src/lib/grades.js";
import { Pyramid } from "../src/components/analytics/pyramid.js";
import { HoldTypeTimeline } from "../src/components/analytics/hold-type-timeline.js";

const today = new Date(2026, 11, 31);
function climb(days, holdType = "sloper", grade = "V2", completed = true) {
  return { climbedAt: new Date(2026, 11, 31 - days, 12).getTime(), holdType, grade, completed };
}
const stats = (rows) => gripProgress(rows, "V5", today);
const render = (component, progress) =>
  renderToStaticMarkup(createElement(component, { progress }));

test("only sends count toward a grade, and only the third marks a milestone", () => {
  const p = stats([
    climb(0),
    climb(12),
    climb(13),
    climb(14),
    climb(5, "sloper", "V3"),
    climb(4, "sloper", "V3"),
    climb(1, "sloper", "V3", false),
  ]);
  const g = p.challenges[2];
  assert.equal(g.current, "V2");
  assert.equal(g.next, "V3");
  assert.equal(g.count, 2);
  assert.deepEqual(g.milestones, [{ grade: "V2", date: climb(12).climbedAt }]);
  const html = renderToStaticMarkup(createElement(Pyramid, { rows: p.rows }));
  assert.doesNotMatch(html, /Climbing pyramid|Completions \/ attempts|<h[23]/);
  assert.match(html.replace(/<[^>]+>/g, " "), /V3\s+2\s+\(67%\)/);
  assert.doesNotMatch(html, /last 4 weeks|Next grade by grip|Slopers need/i);
  assert.match(render(HoldTypeTimeline, p), /Sloper V2/);
  assert.equal(p.rows[0].target, 1);
  assert.equal(p.rows.at(-1).target, 64);
});
test("distinct activity dates and rolling 90-day sends use inclusive local dates", () => {
  const p = stats([
    climb(90),
    climb(89),
    climb(28),
    climb(27, "jug"),
    climb(0, "jug"),
    climb(0, "jug"),
    climb(-1),
  ]);
  assert.equal(p.activeDays, 2);
  assert.equal(p.challenges[2].current, null);
  assert.equal(p.challenges[0].current, "V2");
  assert.equal(p.rows.find((r) => r.label === "V2").sends, 6);
});
test("anniversary splits partial months, attempts count and ties render", () => {
  const rows = [climb(0, "Crimp", "V4", false), climb(1, "jug"), climb(2), climb(366)];
  const p = stats(rows);
  assert.equal(p.years.length, 2);
  assert.deepEqual([...p.years[1].months.values()][0].counts, { jug: 1, crimp: 1, sloper: 0 });
  const html = render(HoldTypeTimeline, p);
  assert.match(html, /Tie · 1/);
  assert.match(html, /Year 2 · Focus/);
});
test("a leap year stays in Year 1 until the anniversary", () => {
  const row = { ...climb(0), climbedAt: new Date(2023, 8, 1, 12).getTime() };
  assert.equal(gripProgress([row], "V5", new Date(2024, 7, 31)).years.length, 1);
  assert.equal(gripProgress([row], "V5", new Date(2024, 8, 1)).years.length, 2);
});
test("all grips at goal have no further challenge", () => {
  const p = stats(
    ["jug", "crimp", "sloper"].flatMap((type) => [1, 2, 3].map((n) => climb(n, type, "V5"))),
  );
  assert.ok(p.challenges.every((g) => g.next === null && g.count === 3));
  assert.match(p.focus, /reached V5/);
});

test("pyramid stops at V6 and distinguishes no attempts from zero completions", () => {
  const { rows } = gripProgress([climb(1, "jug", "V6"), climb(0, "jug", "V6", false), climb(0, "jug", "V5", false), climb(1, "jug", "V7")], GOAL_GRADE, today);
  const html = renderToStaticMarkup(createElement(Pyramid, { rows }));
  assert.doesNotMatch(html, /target|goal|V7/i);
  const text = html.replace(/<[^>]+>/g, " ");
  const grades = ["V6", "V5", "V4", "V3", "V2", "V1", "V0"];
  assert.deepEqual(text.match(/V\d+/g), grades);
  assert.match(text, /V6\s+1\s+\(50%\)/);
  assert.match(text, /V5\s+0\s+\(0%\)/);
  assert.match(text, /V4\s+0\s+\(—\)/);
  for (const label of grades) assert.ok(html.includes(colorMap[label]));
});
