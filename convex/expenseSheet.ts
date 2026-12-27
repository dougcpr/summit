"use node";

import { createHmac } from "node:crypto";
import {
  categories,
  destination,
  expenseCell,
  type Expense,
  type Selection,
} from "../src/lib/expenses";

export class UnconfirmedWrite extends Error {}
export class UndoConflict extends Error {}

async function request(id: string, url: string, secret: string, data: Record<string, unknown>) {
  if (
    !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url) ||
    secret.length < 32 ||
    !id
  )
    throw new Error("Invalid webhook configuration");
  const body = JSON.stringify({ id, ...data, time: Date.now() });
  const mac = createHmac("sha256", secret).update(body).digest("base64");
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body, mac }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new UnconfirmedWrite();
    const receipt = await response.json();
    if (typeof receipt?.ok !== "boolean") throw new UnconfirmedWrite();
    return receipt;
  } catch {
    throw new UnconfirmedWrite();
  }
}

export async function postExpense(id: string, url: string, secret: string, entry: Expense) {
  const { year, row, cell } = destination(entry);
  const label = sheetLabel(year, row, entry.category);
  const { period, cents, requestId } = entry;
  const result = await request(id, url, secret, { period, row, label, cents, requestId });
  const target = year + "!" + cell;
  if (!result.ok) throw new Error("Expense not confirmed");
  if (result.requestId !== requestId || result.target !== target) throw new UnconfirmedWrite();
  return target;
}

export async function latestExpense(
  id: string,
  url: string,
  secret: string,
): Promise<Expense | null> {
  const result = await request(id, url, secret, { op: "last" });
  if (!result.ok) throw new Error("Expense history unavailable");
  if (result.receipt === null) return null;
  const { period, row, cents, requestId } = result.receipt;
  const category = Object.entries(categories[period.slice(0, 4)] ?? {}).find(
    ([, n]) => n === row,
  )?.[0];
  if (!category) throw new Error("Unknown row");
  const entry = { period, category, cents, requestId };
  destination(entry);
  return entry;
}

export async function undoExpense(id: string, url: string, secret: string, requestId: string) {
  // No amount or coordinates. A previous webhook version cannot mistake this for an add.
  const result = await request(id, url, secret, { op: "undo", requestId });
  if (!result.ok && result.conflict) throw new UndoConflict();
  if (!result.ok || result.undone !== requestId) throw new UnconfirmedWrite();
}

function sheetLabel(year: string, row: number, category: string) {
  const label =
    year === "2026" && (row === 16 || row === 21)
      ? process.env["FINANCE_LABEL_2026_" + row]
      : category;
  if (!label) throw new Error("Private label missing");
  return label;
}

export async function readExpenseCell(
  id: string,
  url: string,
  secret: string,
  selection: Selection & { requestId?: string },
): Promise<{ total: number; matched: boolean }> {
  const { year, row, cell } = expenseCell(selection);
  const { period, category, requestId } = selection;
  if (
    requestId !== undefined &&
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requestId)
  )
    throw new Error("Invalid receipt");
  const result = await request(id, url, secret, {
    op: "read",
    period,
    row,
    label: sheetLabel(year, row, category),
    requestId,
  });
  if (
    !result.ok ||
    result.target !== year + "!" + cell ||
    !Number.isSafeInteger(result.total) ||
    typeof result.matched !== "boolean"
  )
    throw new Error("Could not read total");
  return { total: result.total, matched: result.matched };
}
