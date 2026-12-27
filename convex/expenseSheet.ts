"use node";

import { createHmac } from "node:crypto";
import { destination, type Expense } from "../src/lib/expenses";

export class UnconfirmedWrite extends Error {}

export async function postExpense(id: string, url: string, secret: string, entry: Expense) {
  const { year, row, cell } = destination(entry);
  if (
    !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url) ||
    secret.length < 32 ||
    !id
  )
    throw new Error("Invalid webhook configuration");
  const label =
    year === "2026" && (row === 16 || row === 21)
      ? process.env["FINANCE_LABEL_2026_" + row]
      : entry.category;
  if (!label) throw new Error("Private label missing");
  const { period, cents, requestId } = entry;
  const body = JSON.stringify({ id, period, row, label, cents, requestId, time: Date.now() });
  const mac = createHmac("sha256", secret).update(body).digest("base64");
  const target = year + "!" + cell;
  try {
    // Apps Script ContentService redirects the response to googleusercontent.com.
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body, mac }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new UnconfirmedWrite();
    const receipt = await response.json();
    if (receipt?.ok === true && receipt.requestId === requestId && receipt.target === target)
      return target;
    if (receipt?.ok !== false) throw new UnconfirmedWrite();
  } catch {
    throw new UnconfirmedWrite();
  }
  throw new Error("Expense not confirmed");
}
