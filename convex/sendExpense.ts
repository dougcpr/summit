"use node";

import { createSign } from "node:crypto";
import { ConvexError, v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { destination } from "../src/lib/expenses";
import { postExpense, UnconfirmedWrite } from "./expenseSheet";

async function accessToken(credentials: string): Promise<string> {
  const { client_email, private_key } = JSON.parse(credentials);
  const tokenUrl = "https://oauth2.googleapis.com/token";
  const iat = Math.floor(Date.now() / 1000);
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
  const payload =
    encode({ alg: "RS256", typ: "JWT" }) +
    "." +
    encode({
      iss: client_email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: tokenUrl,
      iat,
      exp: iat + 600,
    });
  const signature = createSign("RSA-SHA256").update(payload).sign(private_key, "base64url");
  const res = await fetch(tokenUrl, {
    method: "POST",
    signal: AbortSignal.timeout(12000),
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: payload + "." + signature,
    }),
  });
  if (!res.ok) throw new Error("Google authentication failed");
  const token = (await res.json()).access_token;
  if (!token) throw new Error("No Google token");
  return token;
}

export const send = action({
  args: { period: v.string(), category: v.string(), cents: v.number(), requestId: v.string() },
  handler: async (ctx, entry): Promise<string> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || identity.subject !== process.env.FINANCE_USER_ID)
      throw new ConvexError("Finance is unavailable for this account.");
    const id = process.env.FINANCE_SHEET_ID;
    const key = process.env.FINANCE_SERVICE_ACCOUNT;
    if (!id || !key) throw new ConvexError("Google Sheets is not configured.");
    destination(entry);
    const token = await accessToken(key).catch(() => {
      throw new ConvexError("Check the Google Sheets connection.");
    });
    const lock = await ctx.runMutation(internal.finance.acquire, {});
    if (!lock) throw new ConvexError("Another expense is syncing. Retry shortly.");
    let release = true;
    try {
      return await postExpense(id, token, entry);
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
