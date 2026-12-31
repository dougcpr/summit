import { gradeColors, type GripProgress } from "../../lib/grip-progress";

export function Pyramid({ progress }: { progress: GripProgress }) {
  const { rows, activeDays, challenges, focus } = progress;
  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Climbing pyramid</h2>
        <span className="rounded-full bg-[#e2ebd9] px-3 py-1 text-xs font-semibold text-[#36694d]">
          {rows[0].label} goal
        </span>
      </div>
      <p className="mt-2 text-sm text-[#36694d]">
        ● {activeDays} climbing {activeDays === 1 ? "day" : "days"} in the last 4 weeks
      </p>
      <section className="my-4 border-y border-border/15 py-4">
        <div className="mb-3 flex justify-between text-xs text-[#59665e]">
          <h3 className="uppercase font-semibold">All-time sends</h3>
          <span>Sends / target</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          {rows.map(({ label, sends, target }, i) => {
            const grade = rows.length - 1 - i;
            const empty = i === 0 && sends === 0;
            return (
              <div
                key={label}
                className="min-w-20 rounded-lg text-center text-[13px] leading-7 font-semibold"
                style={{
                  width: 24 + (76 * i) / (rows.length - 1) + "%",
                  backgroundColor: empty ? "transparent" : gradeColors[grade],
                  border: empty ? "1px dashed #a64340" : undefined,
                  color: empty ? "#a64340" : grade === 2 ? "#283b35" : "white",
                }}
              >
                {label} &nbsp; {sends}/{target}
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-lg font-semibold">Next grade by grip</h3>
          <span className="text-xs text-[#59665e]">Last 90 days</span>
        </div>
        {challenges.map((g) => (
          <div key={g.type} className="flex items-center justify-between py-2 text-sm font-medium">
            <span className="flex items-center gap-2 w-19">
              <span className="size-2 rounded-full" style={{ backgroundColor: g.color }} />
              {g.label}
            </span>
            <span className="min-w-18">
              {g.current ?? "—"} → {g.next ?? "Goal"}
            </span>
            <span className="flex gap-1.5" aria-hidden="true">
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className="size-3.5 rounded-full"
                  style={{ backgroundColor: n <= g.count ? g.color : "#dfddcf" }}
                />
              ))}
            </span>
            <span>{g.count} / 3</span>
          </div>
        ))}
        <p className="mt-2 rounded-lg bg-[#e1ead9] p-2 text-center text-sm font-semibold text-[#36694d]">
          {focus}
        </p>
      </section>
    </>
  );
}
