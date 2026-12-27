import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowCounterClockwise,
  ArrowsClockwise,
  Backspace,
  Basket,
  CalendarBlank,
  Car,
  CaretDown,
  CheckCircle,
  ForkKnife,
  House,
  PaperPlaneTilt,
  Receipt,
  UsersThree,
  Wallet,
} from "@phosphor-icons/react";
import { ConvexError } from "convex/values";
import {
  budgetMonth,
  categories,
  destination,
  editAmount,
  months,
  toCents,
  type Expense,
  type Selection,
} from "../lib/expenses";
import "./expense-pad.css";

const periods = Object.keys(categories).flatMap((year) =>
  months.map((_, i) => year + "-" + String(i + 1).padStart(2, "0")),
);
function monthLabel(period: string) {
  return months[Number(period.slice(5)) - 1] + " " + period.slice(0, 4);
}
function label(name: string) {
  return name === "Morgtage" ? "Mortgage" : name;
}
function categoryIcon(category: string) {
  if (category === "Groceries") return Basket;
  if (/dining|eat/i.test(category)) return ForkKnife;
  if (/car|transport/i.test(category)) return Car;
  if (/house|home|rent|mortgage|morgtage|housing/i.test(category)) return House;
  if (/social|dates/i.test(category)) return UsersThree;
  return Receipt;
}
function recover(key: string): Expense | null {
  try {
    const item = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (item) destination(item);
    return item;
  } catch {
    return null;
  }
}

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
type Total = { key: string; cents: number | null };

export function ExpensePad({
  userId,
  send,
  readTotal,
  last,
  undo,
}: {
  userId: string;
  send: (entry: Expense) => Promise<string>;
  readTotal: (
    args: Selection & { requestId?: string },
  ) => Promise<{ total: number; matched: boolean }>;
  last: () => Promise<Expense | null>;
  undo: (args: { requestId: string }) => Promise<null>;
}) {
  const storageKey = "summit.expense." + userId;
  const [pending, setPending] = useState(() => recover(storageKey));
  const [period, setPeriod] = useState(() => pending?.period ?? budgetMonth(new Date()));
  const [category, setCategory] = useState(pending?.category ?? "Groceries");
  const [amount, setAmount] = useState(pending ? (pending.cents / 100).toFixed(2) : "");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(
    pending ? "Unconfirmed expense. Check the sheet or retry this entry." : "",
  );
  const choices = Object.keys(categories[period.slice(0, 4)] ?? {});
  const cents = toCents(amount);
  const Icon = categoryIcon(category);
  const dialog = useRef<HTMLDialogElement>(null);
  const [checking, setChecking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [receipt, setReceipt] = useState<Expense | null>(null);
  const [undoError, setUndoError] = useState("");
  const locked = !!pending || busy || checking || removing || !!receipt;

  const [revision, setRevision] = useState(0);
  const [balance, setBalance] = useState<Total | null>(null);
  const [verify, setVerify] = useState<Expense | null>(null);
  const [before, setBefore] = useState<number | null>(null);
  const key = JSON.stringify([period, category, revision]);
  const selected = choices.includes(category);
  const current = balance?.key === key ? balance.cents : undefined;
  const checkingTotal = busy || removing || current === undefined;
  const refresh = () => setRevision((n) => n + 1);

  useEffect(() => {
    if (!selected || busy || removing) return;
    let active = true;
    const check = pending ?? verify;
    // Keep old responses from replacing a newer selection or a post-write read.
    const timeout = window.setTimeout(() => {
      if (active) setBalance({ key, cents: null });
    }, 15000);
    const timer = window.setTimeout(() => {
      void readTotal({ period, category, ...(check ? { requestId: check.requestId } : {}) }).then(
        ({ total, matched }) => {
          if (!active) return;
          window.clearTimeout(timeout);
          setBalance({ key, cents: total });
          if (!check) return;
          if (matched) {
            if (pending) {
              try {
                sessionStorage.removeItem(storageKey);
              } catch {
                /* still verified in Sheets */
              }
              setPending(null);
              setAmount("");
            }
            setError("");
            setMessage(
              "Verified " +
                currency.format(check.cents / 100) +
                " in " +
                label(category) +
                " · " +
                monthLabel(period),
            );
          } else if (!pending) {
            setError("The sheet didn’t show this receipt. Check it before adding another entry.");
          }
        },
        () => {
          if (active) {
            window.clearTimeout(timeout);
            setBalance({ key, cents: null });
          }
        },
      );
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearTimeout(timeout);
    };
  }, [period, category, key, busy, removing, selected, readTotal, pending, verify, storageKey]);

  useEffect(() => {
    const online = () => setRevision((n) => n + 1);
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);

  function clearComparison() {
    setBefore(null);
    setVerify(null);
    setMessage("");
    setError("");
  }

  async function reviewUndo() {
    if (locked || sending.current) return;
    sending.current = true;
    setChecking(true);
    setUndoError("");
    clearComparison();
    try {
      const item = await last();
      if (!item) {
        setMessage("No recent Summit expense to undo.");
        return;
      }
      setReceipt(item);
      dialog.current?.showModal();
    } catch {
      setError("Couldn’t check your latest expense. Try Undo again.");
    } finally {
      sending.current = false;
      setChecking(false);
    }
  }

  async function confirmUndo() {
    if (!receipt || sending.current) return;
    sending.current = true;
    setRemoving(true);
    setUndoError("");
    try {
      await undo({ requestId: receipt.requestId });
      refresh();
      setMessage(
        "Removed $" +
          (receipt.cents / 100).toFixed(2) +
          " from " +
          label(receipt.category) +
          " · " +
          monthLabel(receipt.period),
      );
      dialog.current?.close();
    } catch (reason) {
      setUndoError(
        reason instanceof ConvexError && typeof reason.data === "string"
          ? reason.data
          : "Undo not confirmed. Check the sheet before retrying.",
      );
    } finally {
      sending.current = false;
      setRemoving(false);
    }
  }

  function edit(input: string) {
    if (locked) return;
    setAmount((value) => editAmount(value, input));
    clearComparison();
  }

  async function submit() {
    if (sending.current || receipt || !cents || !choices.includes(category)) return;
    sending.current = true;
    setBusy(true);
    if (!pending) setBefore(current ?? null);
    setVerify(null);
    setError("");
    setMessage("");
    const entry = pending ?? { category, period, cents, requestId: crypto.randomUUID() };
    try {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(entry));
      } catch {
        setError("Enable session storage to send. No expense was sent.");
        return;
      }
      setPending(entry);
      const cell = await send(entry);
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        /* send already confirmed */
      }
      setPending(null);
      setVerify(entry);
      setAmount("");
      setMessage("$" + (cents / 100).toFixed(2) + " added to " + label(category) + " · " + cell);
    } catch (reason) {
      setError(
        reason instanceof ConvexError && typeof reason.data === "string"
          ? reason.data
          : "Could not confirm. Check the sheet before retrying.",
      );
    } finally {
      sending.current = false;
      refresh();
      setBusy(false);
    }
  }

  return (
    <section
      className="finance"
      aria-label="Log expense"
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey || e.altKey) return;
        if (/^[0-9.]$/.test(e.key) || e.key === "Backspace") {
          e.preventDefault();
          edit(e.key);
        }
      }}
    >
      <header>
        <div>
          <p className="eyebrow">
            <Wallet weight="fill" size={17} /> Finance
          </p>
          <h1>Log expense</h1>
        </div>
        <svg aria-hidden="true" viewBox="0 0 120 56" width="110">
          <circle cx="88" cy="16" r="12" fill="#e8b96c" />
          <path d="M0 51 34 16 45 27 67 3 114 51Z" fill="#a7b78b" />
          <path d="M45 27 67 3 85 22 72 18 67 25 62 19Z" fill="#fffdf5" />
          <path d="M1 51 27 34 44 41 69 28 93 39 116 51Z" fill="#66884f" />
          <path d="M0 51 20 43 53 49 90 38 119 51Z" fill="#3f6138" />
        </svg>
      </header>
      <div className="expense-tools">
        <label className="period">
          <CalendarBlank size={20} />
          <span>{monthLabel(period)}</span>
          <CaretDown weight="bold" size={14} />
          <select
            aria-label="Budget month"
            value={period}
            disabled={locked}
            onChange={(e) => {
              const next = e.target.value;
              setPeriod(next);
              if (!Object.keys(categories[next.slice(0, 4)]).includes(category)) setCategory("");
              clearComparison();
            }}
          >
            {!periods.includes(period) && (
              <option value={period} disabled>
                Choose month
              </option>
            )}
            {periods.map((p) => (
              <option key={p} value={p}>
                {monthLabel(p)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="expense-undo"
          disabled={locked}
          onClick={reviewUndo}
          aria-label="Undo last expense"
        >
          <ArrowCounterClockwise weight="bold" size={18} />
          {checking ? "Checking…" : "Undo"}
        </button>
      </div>
      <dialog
        ref={dialog}
        className="undo-dialog"
        aria-labelledby="undo-heading"
        onCancel={(e) => {
          if (removing) e.preventDefault();
        }}
        onClose={() => {
          setReceipt(null);
          setUndoError("");
        }}
      >
        <h2 id="undo-heading">Undo last expense?</h2>
        {receipt && (
          <p>
            Remove <strong>${(receipt.cents / 100).toFixed(2)}</strong> from{" "}
            <strong>{label(receipt.category)}</strong> for {monthLabel(receipt.period)} in Google
            Sheets?
          </p>
        )}
        {undoError && (
          <p role="alert" className="text-danger">
            {undoError}
          </p>
        )}
        <div>
          <button type="button" disabled={removing} onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="button" disabled={removing} onClick={confirmUndo}>
            {removing ? "Removing…" : "Remove expense"}
          </button>
        </div>
      </dialog>
      {selected && (
        <div className="sheet-total">
          <div>
            <span className="eyebrow">In Sheets · {label(category)}</span>
            <div role="status" aria-label="Sheet total">
              {checkingTotal ? (
                busy || removing ? (
                  "Updating…"
                ) : (
                  "Checking…"
                )
              ) : current === null ? (
                "Total unavailable"
              ) : (
                <>
                  {before !== null && (verify || pending) && before !== current && (
                    <span className="prior">{currency.format(before / 100)} → </span>
                  )}
                  <strong>{currency.format(current / 100)}</strong>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Refresh sheet total"
            disabled={checkingTotal}
            onClick={refresh}
          >
            <ArrowsClockwise weight="bold" size={21} />
          </button>
        </div>
      )}
      <div className="expense-card">
        <div className="amount">
          <div>
            <span className="eyebrow">Amount · USD</span>
            <output aria-label="Amount" tabIndex={0} className={amount.length > 7 ? "compact" : ""}>
              <span>$</span>
              {amount || "0.00"}
            </output>
          </div>
          <button
            type="button"
            aria-label="Backspace"
            disabled={locked || !amount}
            onClick={() => edit("Backspace")}
          >
            <Backspace size={29} />
          </button>
        </div>
        <div className="pad">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "Clear"].map((k) => (
            <button type="button" key={k} disabled={locked} onClick={() => edit(k)}>
              {k}
            </button>
          ))}
          <label className="category">
            <span className="eyebrow">Category</span>
            <Icon size={34} weight="duotone" />
            <span>{label(category) || "Choose"}</span>
            <CaretDown size={15} weight="bold" />
            <select
              aria-label="Category"
              disabled={locked}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                clearComparison();
              }}
            >
              {!category && (
                <option value="" disabled>
                  Choose a category
                </option>
              )}
              {choices.map((c) => (
                <option key={c} value={c}>
                  {label(c)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="send"
            disabled={
              busy ||
              checking ||
              removing ||
              !!receipt ||
              cents === 0 ||
              !choices.includes(category)
            }
            onClick={submit}
          >
            <PaperPlaneTilt size={32} weight="fill" />
            {busy ? "Sending…" : pending ? "Retry" : "Send"}
          </button>
        </div>
      </div>
      <div role="status" className="status">
        {error ? (
          <div className="text-danger">
            {error}
            {pending && !busy && (
              <button
                type="button"
                onClick={() => {
                  sessionStorage.removeItem(storageKey);
                  setBefore(null);
                  setPending(null);
                  setError("");
                  setAmount("");
                }}
              >
                Dismiss entry
              </button>
            )}
          </div>
        ) : message ? (
          <>
            <CheckCircle size={20} />
            {message}
          </>
        ) : (
          <>
            <ArrowUpRight size={18} />
            {label(category) || "Select a category"} · {monthLabel(period)}
          </>
        )}
      </div>
    </section>
  );
}
