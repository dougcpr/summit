import { colorMap, gradeTextColor } from "../../lib/grades";
import type { computePyramid } from "../../../convex/analyticsHelpers";

export function Pyramid({ rows }: { rows: ReturnType<typeof computePyramid>["rows"] }) {
  if (!rows.length) return null;
  return (
    <>
      <h2 className="text-xl font-bold">Climbing pyramid</h2>
      <section className="mt-4 border-y border-border/15 py-4">
        <div className="mb-3 flex justify-between text-xs text-border/80">
          <h3 className="uppercase font-semibold">All time</h3>
          <span>Completions / attempts</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          {rows.map(({ label, sends, attempts }, i) => (
            <div
              key={label}
              className="min-w-24 rounded-lg text-center text-[13px] leading-6 font-semibold tabular-nums"
              style={{
                width: 28 + (72 * i) / Math.max(1, rows.length - 1) + "%",
                backgroundColor: colorMap[label],
                color: gradeTextColor(label),
              }}
            >
              {label} &nbsp; {sends}/{attempts}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
