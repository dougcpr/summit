import { internalMutation, query } from "./_generated/server";
import { v } from "convex/values";

export const available = query({
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return (
      !!identity &&
      identity.subject === process.env.FINANCE_USER_ID &&
      !!process.env.FINANCE_WEBHOOK_URL &&
      !!process.env.FINANCE_WEBHOOK_SECRET &&
      !!process.env.FINANCE_SHEET_ID
    );
  },
});

// Serialize Summit's read-modify-write across tabs and devices, without storing
// spending data. Expiration releases an abandoned lease after a crashed action.
export const acquire = internalMutation({
  args: {},
  handler: async (ctx) => {
    const lock = await ctx.db.query("financeLock").unique();
    if (lock) {
      if (lock._creationTime + 90000 > Date.now()) return null;
      await ctx.db.delete(lock._id);
    }
    return await ctx.db.insert("financeLock", {});
  },
});

export const release = internalMutation({
  args: { id: v.id("financeLock") },
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
  },
});
