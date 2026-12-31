import { getDateKey } from "./dates";

// Always navigate from day one, including when today is the 29th–31st.
export function monthStart(date: Date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

export function monthDays(month: Date) {
  const year = month.getFullYear();
  const index = month.getMonth();
  const length = new Date(year, index + 1, 0).getDate();
  return Array.from({ length }, (_, i) => getDateKey(new Date(year, index, i + 1)));
}

export function journeyActivity(
  climbs: { date: string; count: number }[],
  training: { date: string; types: string[] }[],
  today: Date,
) {
  const end = getDateKey(today);
  const start = new Date(today);
  start.setDate(start.getDate() - 27);
  const from = getDateKey(start);
  const days = new Map<string, Set<string>>();
  const totals = new Map<string, number>();
  function record(date: string, type: string) {
    if (date > end) return;
    const types = days.get(date) ?? new Set<string>();
    if (types.has(type)) return;
    types.add(type);
    days.set(date, types);
    totals.set(type, (totals.get(type) ?? 0) + Number(date >= from));
  }
  for (const { date, count } of climbs) if (count > 0) record(date, "climbing");
  for (const { date, types } of training) for (const type of types) record(date, type);
  const active = Array.from(days.keys()).filter((date) => date >= from).length;
  return { days, totals, start, active };
}
