import { useState } from "react";
import { gradeColors, grips, type GripProgress } from "../../lib/grip-progress";
import { gradeIndex } from "../../lib/grades";

const monthName = new Intl.DateTimeFormat("en-US", { month: "short" });
const fullDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

function Progress({ progress }: { progress: GripProgress }) {
  const { start, end } = progress.years[0];
  const first = new Date(start);
  return (
    <>
      <h3 className="font-semibold">When you reached each grade</h3>
      <p className="text-sm text-[#59665e] mb-4">Each bubble marks your third send.</p>
      <div className="ml-14 grid grid-cols-6 text-xs text-[#59665e]">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i}>
            {monthName.format(new Date(first.getFullYear(), first.getMonth() + 2 * i, 1))}
          </span>
        ))}
      </div>
      {progress.challenges.map(({ type, label, milestones }) => {
        // Keep nearby dates in separate lanes so early milestones stay readable.
        const lanes: { first: string; last: number }[] = [];
        const points = milestones.map((m) => {
          const pos = (m.date - start) / (end - start);
          let lane = lanes.findIndex((prev) => pos - prev.last >= 0.17);
          if (lane < 0) lane = lanes.length;
          lanes[lane] = { first: lanes[lane]?.first ?? m.grade, last: pos };
          return { ...m, pos, lane };
        });
        return (
          <div key={type} className="flex items-center text-sm mt-2">
            <span className="w-14 shrink-0 font-medium">{label}</span>
            <div className="relative flex-1" style={{ height: Math.max(1, lanes.length) * 34 }}>
              {points.length === 0 && (
                <span className="text-xs leading-8 text-[#59665e]">No grade reached</span>
              )}
              {lanes.map((lastPosition, i) => (
                <div
                  key={lastPosition.first}
                  className="absolute w-full border-t border-border/20"
                  style={{ top: i * 34 + 17 }}
                />
              ))}
              {points.map(({ grade, date, pos, lane }) => {
                const index = gradeIndex(grade);
                const hint = label + " " + grade + " · " + fullDate.format(date);
                return (
                  <span
                    key={grade}
                    title={hint}
                    aria-label={hint}
                    role="img"
                    className="absolute grid place-items-center size-7 rounded-full text-[11px] font-semibold"
                    style={{
                      top: lane * 34 + 3,
                      left: `calc((100% - 28px) * ${pos})`,
                      color: index === 2 ? "#283b35" : "white",
                      backgroundColor: gradeColors[index],
                    }}
                  >
                    {grade}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}

function Focus({ year }: { year: GripProgress["years"][number] }) {
  return (
    <>
      <h3 className="font-semibold">Most attempted grip by month</h3>
      <p className="text-sm text-[#59665e]">Each bar shows your mix of attempts.</p>
      <div className="flex gap-6 my-3 text-xs">
        {grips.map((g) => (
          <span className="flex items-center gap-2" key={g.type}>
            <span className="size-2 rounded-full" style={{ backgroundColor: g.color }} />
            {g.label}
          </span>
        ))}
      </div>
      {!year.months.size && <p className="text-sm">No attempts logged this year.</p>}
      {Array.from(year.months.values()).map(({ start, counts }) => {
        const max = Math.max(...Object.values(counts));
        const leaders = grips.filter((g) => counts[g.type] === max);
        const summary = grips.map((g) => g.label + ": " + counts[g.type]).join(", ");
        return (
          <div key={start} className="flex items-center gap-2 text-xs font-medium py-1.5">
            <span className="w-12">
              {monthName.format(start)} ’{String(new Date(start).getFullYear()).slice(-2)}
            </span>
            <div className="flex flex-1 gap-0.5" role="img" aria-label={summary} title={summary}>
              {grips
                .filter((g) => counts[g.type])
                .map((g) => (
                  <span
                    key={g.type}
                    className="h-4 rounded-sm"
                    style={{ backgroundColor: g.color, flex: counts[g.type] }}
                  />
                ))}
            </div>
            <span
              className="text-right min-w-20"
              style={{ color: leaders.length === 1 ? leaders[0].color : undefined }}
            >
              {leaders.length === 1 ? leaders[0].label : "Tie"} · {max}
            </span>
          </div>
        );
      })}
    </>
  );
}

export function HoldTypeTimeline({ progress }: { progress: GripProgress }) {
  const { years } = progress;
  const [selected, setSelected] = useState<number | null>(null);
  const index = Math.min(selected ?? years.length - 1, years.length - 1);
  return (
    <section className="mt-4">
      <div
        className="flex flex-wrap gap-1 rounded-xl bg-[#ece9dc] p-1 mb-4"
        role="group"
        aria-label="Climbing year"
      >
        {years.map((year, i) => (
          <button
            key={year.start}
            aria-pressed={i === index}
            className="flex-1 min-w-30 rounded-lg py-2 text-xs font-semibold aria-pressed:bg-[#283b35] aria-pressed:text-white"
            onClick={() => setSelected(i)}
          >
            Year {i + 1} · {i === 0 ? "Progress" : "Focus"}
          </button>
        ))}
      </div>
      {index === 0 ? <Progress progress={progress} /> : <Focus year={years[index]} />}
    </section>
  );
}
