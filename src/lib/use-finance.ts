import { useQueries } from "convex/react";
import { api } from "@convex/_generated/api";

// Convex uses the request object's identity for its subscription. Rebuilding
// this on every render schedules a new render even when nothing has changed.
const financeQuery = { enabled: { query: api.finance.available, args: {} } };

// An unavailable function during a staged rollout must not break existing tabs.
export function useFinance() {
  const { enabled } = useQueries(financeQuery);
  return enabled === undefined ? undefined : enabled === true;
}
