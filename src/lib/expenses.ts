// Expense inputs only. Do not infer a write destination from arbitrary sheet text.
export const categories: Record<string, Record<string, number>> = {
  "2026": {
    Groceries: 3,
    Home: 4,
    "Out to Eat": 5,
    Rent: 6,
    Social: 7,
    Transportation: 8,
    Morgtage: 11,
    Dates: 12,
    "Car Insurance": 13,
    Utilities: 14,
    "Home Insurance": 15,
    "Local dining": 16,
    Car: 18,
    Housing: 20,
    "Other expenses": 21,
    "Out of Pocket": 22,
  },
  "2027": {
    Groceries: 3,
    Home: 4,
    "Dining out": 5,
    Mortgage: 6,
    "Social & dates": 7,
    Transportation: 8,
    "Car insurance": 11,
    Utilities: 12,
    "Home insurance": 13,
    "Out of pocket": 22,
  },
};

export const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export type Expense = {
  period: string;
  category: string;
  cents: number;
  requestId: string;
};

export function budgetMonth(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return part("year") + "-" + part("month");
}

export function editAmount(text: string, key: string) {
  if (key === "Backspace") return text.slice(0, -1);
  if (key === "Clear") return "";
  if (!/^[0-9.]$/.test(key)) return text;
  const next = (text + key).replace(/^0(?=\d)/, "").replace(/^\./, "0.");
  return /^\d{1,7}(\.\d{0,2})?$/.test(next) ? next : text;
}

export function toCents(text: string) {
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export type Selection = Pick<Expense, "period" | "category">;

export function expenseCell({ period, category }: Selection) {
  const year = period.slice(0, 4);
  const index = Number(period.slice(5)) - 1;
  const row = categories[year]?.[category];
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !Number.isInteger(row))
    throw new Error("Invalid selection");
  const column = "CDEGHIKLMOPQ"[index];
  return { year, header: months[index], cell: column + row, row, column };
}

export function destination(entry: Expense) {
  const { cents, requestId } = entry;
  if (
    !Number.isSafeInteger(cents) ||
    cents < 1 ||
    cents > 999999999 ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requestId)
  ) {
    throw new Error("Invalid expense");
  }
  return expenseCell(entry);
}
