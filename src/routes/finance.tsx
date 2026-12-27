import { useFinance } from "../lib/use-finance";
import { createFileRoute } from "@tanstack/react-router";
import { useAction } from "convex/react";
import { useAuth } from "@clerk/clerk-react";
import { api } from "@convex/_generated/api";
import { ExpensePad } from "../components/expense-pad";

export const Route = createFileRoute("/finance")({ component: Finance });

function Finance() {
  const available = useFinance();
  const send = useAction(api.sendExpense.send);
  const readTotal = useAction(api.sendExpense.total);
  const last = useAction(api.sendExpense.last);
  const undo = useAction(api.sendExpense.undo);
  const { userId } = useAuth();
  if (available === undefined) return null;
  if (!available || !userId) return <p className="p-6">Finance is unavailable for this account.</p>;
  return (
    <ExpensePad
      key={userId}
      userId={userId}
      send={send}
      readTotal={readTotal}
      last={last}
      undo={undo}
    />
  );
}
