import { computePyramid, type ClimbDoc } from "../../convex/analyticsHelpers";
import { getDateKey } from "./dates";
import { GRADES, type HoldType } from "./grades";

export const grips = [
  { type: "jug", label: "Jug", color: "#906117" },
  { type: "crimp", label: "Crimp", color: "#a34b5d" },
  { type: "sloper", label: "Sloper", color: "#36694d" },
] as const;

export const gradeColors = ["#597a47", "#36648a", "#d9b84f", "#ae4962", "#ac591e", "#a64340"];
type Milestone = { grade: string; date: number };
type Month = { start: number; counts: Record<HoldType, number> };

export function gripProgress(climbs: ClimbDoc[], goal: string, now: Date) {
  const grades = GRADES.slice(0, GRADES.findIndex((g) => g === goal) + 1);
  const today = new Date(now).setHours(0, 0, 0, 0);
  const daysAgo = (n: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - n).getTime();
  const recentStart = daysAgo(89);
  const fourWeeks = daysAgo(27);
  const active = new Set<string>();
  const tomorrow = daysAgo(-1);
  const sorted = climbs
    .filter((c) => c.climbedAt < tomorrow)
    .sort((a, b) => a.climbedAt - b.climbedAt);
  const start = new Date(sorted[0]?.climbedAt ?? today);
  start.setHours(0, 0, 0, 0);
  // Use climbing anniversaries, even when the first year contains a leap day.
  const anniversary = (i: number) =>
    new Date(start.getFullYear() + i, start.getMonth(), start.getDate()).getTime();
  const years = [];
  for (let i = 0; anniversary(i) <= today; i++) {
    years.push({
      start: anniversary(i),
      end: anniversary(i + 1),
      months: new Map<number, Month>(),
    });
  }
  const stats = grips.map((grip) => ({
    ...grip,
    milestones: [] as Milestone[],
    sends: grades.map(() => 0),
    recent: grades.map(() => 0),
  }));
  let year = 0;
  for (const climb of sorted) {
    const date = new Date(climb.climbedAt);
    if (climb.climbedAt >= fourWeeks) active.add(getDateKey(date));
    const grip = stats.find((g) => g.type === climb.holdType.toLowerCase());
    if (!grip) continue;
    while (climb.climbedAt >= years[year].end) year++;
    const months = years[year].months;
    const key = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
    const month = months.get(key) ?? { start: key, counts: { jug: 0, crimp: 0, sloper: 0 } };
    month.counts[grip.type]++;
    months.set(key, month);
    const grade = grades.findIndex((g) => g === climb.grade);
    if (!climb.completed || grade < 0) continue;
    if (climb.climbedAt >= recentStart) grip.recent[grade]++;
    if (++grip.sends[grade] === 3 && year === 0)
      grip.milestones.push({ grade: climb.grade, date: climb.climbedAt });
  }
  const challenges = stats.map(({ type, label, color, milestones, recent }) => {
    let level = -1;
    recent.forEach((count, i) => {
      if (count >= 3) level = i;
    });
    return {
      type,
      label,
      color,
      milestones,
      current: grades[level] ?? null,
      next: grades[level + 1] ?? null,
      count: recent[level + 1] ?? 3,
      level,
    };
  });
  const closest = challenges
    .filter((g) => g.next)
    .sort((a, b) => b.count - a.count || a.level - b.level)[0];
  const remaining = closest ? 3 - closest.count : 0;
  const focus = closest
    ? `${closest.label}s need ${remaining} more ${remaining === 1 ? "send" : "sends"} at ${closest.next}.`
    : `All three grips have reached ${goal}.`;
  return {
    rows: computePyramid(sorted, goal).rows,
    activeDays: active.size,
    challenges,
    focus,
    years,
  };
}
export type GripProgress = ReturnType<typeof gripProgress>;
