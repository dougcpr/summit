"use node";

import { ConvexError, v } from "convex/values";
import { action, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { destination, type Expense } from "../src/lib/expenses";
import {
  latestExpense,
  readExpenseCell,
  postExpense,
  undoExpense,
  UndoConflict,
  UnconfirmedWrite,
} from "./expenseSheet";

async function settings(ctx: ActionCtx): Promise<[string, string, string]> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || identity.subject !== process.env.FINANCE_USER_ID)
    throw new ConvexError("Finance is unavailable for this account.");
  const id = process.env.FINANCE_SHEET_ID;
  const url = process.env.FINANCE_WEBHOOK_URL;
  const secret = process.env.FINANCE_WEBHOOK_SECRET;
  if (!id || !url || !secret) throw new ConvexError("Google Sheets is not configured.");
  return [id, url, secret];
}

async function write<T>(ctx: ActionCtx, run: () => Promise<T>): Promise<T> {
  const lock = await ctx.runMutation(internal.finance.acquire, {});
  if (!lock) throw new ConvexError("Another expense is syncing. Retry shortly.");
  let release = true;
  try {
    return await run();
  } catch (error) {
    if (error instanceof UndoConflict)
      throw new ConvexError(
        "The latest expense or sheet changed. Nothing was removed. Refresh to check the latest entry.",
      );
    if (error instanceof UnconfirmedWrite) {
      release = false;
      throw new ConvexError(
        "Change not confirmed. Check the sheet and wait 90 seconds before retrying.",
      );
    }
    throw new ConvexError(
      "Could not confirm this entry. Check sheet access and the selected cell before retrying.",
    );
  } finally {
    if (release) await ctx.runMutation(internal.finance.release, { id: lock });
  }
}

export const send = action({
  args: { period: v.string(), category: v.string(), cents: v.number(), requestId: v.string() },
  handler: async (ctx, entry): Promise<string> => {
    const config = await settings(ctx);
    destination(entry);
    return write(ctx, () => postExpense(...config, entry));
  },
});

export const last = action({
  args: {},
  handler: async (ctx): Promise<Expense | null> => {
    const config = await settings(ctx);
    try {
      return await latestExpense(...config);
    } catch {
      throw new ConvexError("Could not load the latest expense.");
    }
  },
});

export const undo = action({
  args: { requestId: v.string() },
  handler: async (ctx, { requestId }): Promise<null> => {
    const config = await settings(ctx);
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requestId))
      throw new ConvexError("Invalid expense receipt.");
    await write(ctx, () => undoExpense(...config, requestId));
    return null;
  },
});

export const total = action({
  args: { period: v.string(), category: v.string(), requestId: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ total: number; matched: boolean }> => {
    const config = await settings(ctx);
    try {
      return await readExpenseCell(...config, args);
    } catch {
      throw new ConvexError("Could not read the current sheet total.");
    }
  },
});
