import { colorMap, gradeIndex, gradeTextColor } from "../../lib/grades";
import type { computePyramid } from "../../../convex/analyticsHelpers";

export function Pyramid({ rows }: { rows: ReturnType<typeof computePyramid>["rows"] }) {
  const visibleRows = rows.filter(({ label }) => gradeIndex(label) <= gradeIndex("V6"));
  if (!visibleRows.length) return null;
  return (
    <section
      aria-label="All-time completions and success rate by grade"
      className="flex flex-col items-center gap-1 border-b border-border/15 pb-4"
    >
      {visibleRows.map(({ label, sends, attempts }, i) => {
        const rate = attempts ? Math.round((100 * sends) / attempts) + "%" : "—";
        return (
          <div
            key={label}
            className="flex min-w-28 items-baseline justify-center gap-2 rounded-lg px-2 text-[13px] leading-7 font-semibold tabular-nums"
            style={{
              width: 28 + (72 * i) / Math.max(1, visibleRows.length - 1) + "%",
              backgroundColor: colorMap[label],
              color: gradeTextColor(label),
            }}
          >
            <span>{label}</span>
            <span>{sends}</span>
            <span className="text-xs font-medium">({rate})</span>
          </div>
        );
      })}
    </section>
  );
}
