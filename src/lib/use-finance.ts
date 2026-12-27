import { useQueries } from "convex/react";
import { api } from "@convex/_generated/api";

// An unavailable function during a staged rollout must not break existing tabs.
export function useFinance() {
  const { enabled } = useQueries({ enabled: { query: api.finance.available, args: {} } });
  return enabled === undefined ? undefined : enabled === true;
}
