"use node";

import { ConvexError, v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { destination } from "../src/lib/expenses";
import { postExpense, UnconfirmedWrite } from "./expenseSheet";

export const send = action({
  args: { period: v.string(), category: v.string(), cents: v.number(), requestId: v.string() },
  handler: async (ctx, entry): Promise<string> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || identity.subject !== process.env.FINANCE_USER_ID)
      throw new ConvexError("Finance is unavailable for this account.");
    const id = process.env.FINANCE_SHEET_ID;
    const url = process.env.FINANCE_WEBHOOK_URL;
    const secret = process.env.FINANCE_WEBHOOK_SECRET;
    if (!id || !url || !secret) throw new ConvexError("Google Sheets is not configured.");
    destination(entry);
    const lock = await ctx.runMutation(internal.finance.acquire, {});
    if (!lock) throw new ConvexError("Another expense is syncing. Retry shortly.");
    let release = true;
    try {
      return await postExpense(id, url, secret, entry);
    } catch (error) {
      if (error instanceof UnconfirmedWrite) {
        // Google may still finish a timed-out request. Let the lease expire.
        release = false;
        throw new ConvexError("Write not confirmed. Wait 90 seconds, then retry this same entry.");
      }
      throw new ConvexError(
        "Could not confirm this entry. Check sheet access and the selected cell before retrying.",
      );
    } finally {
      if (release) await ctx.runMutation(internal.finance.release, { id: lock });
    }
  },
});
