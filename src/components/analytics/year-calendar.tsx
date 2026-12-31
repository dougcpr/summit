import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CaretLeft, CaretRight, FlagCheckered, Mountains, Trophy } from "@phosphor-icons/react";
import { ACTIVITIES, type ActivityType } from "../../lib/activities";
import { getDateKey } from "../../lib/dates";
import { COMPETITION_DATES } from "../../lib/grades";
import { journeyActivity, monthDays, monthStart } from "../../lib/journey";

const colors: Record<ActivityType | "climbing", string> = {
  climbing: "#36648a",
  strength: "#42745b",
  fingerboard: "#ae5732",
  walking: "#94661a",
  basketball: "#77609a",
  volleyball: "#a34270",
  skateboarding: "#167975",
};
const activities = [
  { type: "climbing" as const, label: "Climbing", icon: Mountains },
  ...ACTIVITIES,
];
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });
const dayCount = (n: number) => n + (n === 1 ? " active day" : " active days");

export function JourneyCalendar({
  data,
  trainingData,
  goalDate,
}: {
  data: { date: string; count: number }[];
  trainingData: { date: string; types: string[] }[];
  goalDate: string | null;
}) {
  const navigate = useNavigate();
  const now = new Date();
  const today = getDateKey(now);
  const [month, setMonth] = useState(() => monthStart(now));
  const [filter, setFilter] = useState<string | null>(null);
  const current = month.getTime() === monthStart(now).getTime();
  const { days, totals, start, active } = journeyActivity(data, trainingData, now);
  const dates = monthDays(month);
  const visible = activities.filter((a) => totals.has(a.type));
  const matches = (date: string) => (filter ? days.get(date)?.has(filter) : days.has(date));
  const selected = activities.find((a) => a.type === filter);
  const title = monthLabel.format(month);

  return (
    <div style={{ fontFamily: "Inter, sans-serif", color: "#283b35" }}>
      <div className="flex justify-between items-center mb-3">
        <button
          aria-label="Previous month"
          className="p-3"
          onClick={() => setMonth((m) => monthStart(m, -1))}
        >
          <CaretLeft size={20} weight="bold" />
        </button>
        <h2 aria-live="polite" className="text-lg font-semibold">
          {title}
        </h2>
        <button
          aria-label="Next month"
          className="p-3 disabled:opacity-25"
          disabled={current}
          onClick={() => setMonth((m) => monthStart(m, 1))}
        >
          <CaretRight size={20} weight="bold" />
        </button>
      </div>
      <section className="border-y border-border/15 py-4">
        <div className="flex justify-between items-baseline">
          <h3 className="text-xl font-semibold">Last 4 weeks</h3>
          <span className="text-sm font-semibold text-[#42745b]">{dayCount(active)}</span>
        </div>
        <p className="my-2 text-sm text-[#65746e]">
          {shortDate.format(start)} – {shortDate.format(now)}
        </p>
        {!visible.length && <p className="text-sm">Tap a date below to log your first activity.</p>}
        {visible.map(({ type, label, icon: Icon }) => {
          const count = totals.get(type) ?? 0;
          return (
            <button
              key={type}
              aria-pressed={filter === type}
              aria-label={label + ", " + dayCount(count) + ", filter calendar"}
              onClick={() => setFilter(filter === type ? null : type)}
              className="grid w-full grid-cols-[minmax(7.5rem,38%)_1fr_2rem] items-center min-h-9 rounded-lg text-sm aria-pressed:bg-primary/15"
            >
              <span className="flex items-center gap-2 font-medium">
                <Icon size={19} weight="bold" color={colors[type]} />
                {label}
              </span>
              <span className="flex gap-px" aria-hidden="true">
                {Array.from({ length: 28 }, (_, i) => (
                  <span
                    key={i}
                    className="h-3 flex-1 rounded-sm"
                    style={{ backgroundColor: i < count ? colors[type] : "#e2dfd1" }}
                  />
                ))}
              </span>
              <span className="text-right tabular-nums">{count}d</span>
            </button>
          );
        })}
      </section>
      <section aria-label={title} className="pt-4">
        <div className="flex items-center justify-between mb-3">
          {current ? (
            <h3 className="font-semibold">This month</h3>
          ) : (
            <button
              className="text-sm underline underline-offset-4"
              onClick={() => setMonth(monthStart(now))}
            >
              Back to today
            </button>
          )}
          <span aria-live="polite" className="text-sm">
            {selected && selected.label + " · "}
            {dayCount(dates.filter(matches).length)}
          </span>
        </div>
        <div className="grid grid-cols-7 text-center">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <span key={day} className="text-xs text-[#65746e] pb-1">
              {day}
            </span>
          ))}
          {dates.map((date, i) => {
            const isToday = date === today;
            const goal = date === goalDate;
            const comp = COMPETITION_DATES.some((c) => c.date === date);
            const logged = visible.filter((a) => days.get(date)?.has(a.type));
            const dots = logged.filter((a) => !filter || a.type === filter);
            return (
              <button
                key={date}
                disabled={date > today}
                aria-current={isToday ? "date" : undefined}
                aria-label={[
                  date,
                  ...logged.map((a) => a.label),
                  goal && "Goal",
                  comp && "Competition",
                ]
                  .filter(Boolean)
                  .join(", ")}
                style={{ gridColumnStart: i === 0 ? month.getDay() + 1 : undefined }}
                onClick={() => navigate({ to: "/log", search: { date } })}
                className={`relative flex h-11 flex-col items-center justify-center rounded-xl disabled:opacity-45 enabled:hover:ring-1 ${isToday ? "bg-[#283b35] text-white" : matches(date) ? "font-semibold" : "text-[#65746e]"}`}
              >
                {i + 1}
                <span className="flex gap-0.5 h-2 items-center">
                  {dots.map((a) => (
                    <span
                      key={a.type}
                      className="size-1 rounded-full"
                      style={{
                        backgroundColor: colors[a.type],
                        boxShadow: isToday ? "0 0 0 1px white" : undefined,
                      }}
                    />
                  ))}
                </span>
                {goal && <FlagCheckered className="absolute top-0 right-0" size={12} />}
                {comp && <Trophy className="absolute top-0 left-0" size={12} weight="fill" />}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
