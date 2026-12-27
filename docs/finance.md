# Finance

The Finance tab is private to one Clerk user. Deploy the Convex functions and schema before the frontend. Set these values in the target Convex deployment, never in VITE variables or git.

- `FINANCE_SHEET_ID` is the segment after `/spreadsheets/d/` in the budget URL.
- `FINANCE_USER_ID` is the owner's Clerk user ID, including the `user_` prefix.
- `FINANCE_WEBHOOK_SECRET` is a new random 32-byte secret encoded as hex. Set it in both Convex and the standalone script's private properties.
- `FINANCE_WEBHOOK_URL` is the deployed Apps Script web app URL ending in `/exec`.
- `FINANCE_LABEL_2026_16` and `FINANCE_LABEL_2026_21` are the exact A16 and A21 text for the two custom 2026 categories. Summit shows generic aliases for those rows. Missing values disable writes to those two rows only.

## Apps Script setup

Create a private standalone project at script.google.com and paste `apps-script/Code.gs` into the editor. Under Project Settings add `FINANCE_SHEET_ID` and `FINANCE_WEBHOOK_SECRET` as script properties matching Convex. Keep the project private. Deploy a new web app executing as yourself with access set to Anyone so the server can POST without a Google session. Authorize only the project you control. Google grants the script account-wide spreadsheet permissions. The code pins writes to one workbook, verifies a signed request and its age before opening it, and restricts the target rows and months. The public endpoint can consume execution quota even for rejected requests. Keep the URL server-side and archive the deployment to disable it.

Copy the web app URL into the Convex deployment used by the frontend. After script edits, update the deployment to a new version. No service account key is required. For rotation replace the secret in both stores.

Use a test workbook and development credentials first. Set the owner ID last. Check the Finance tab, then choose a month, enter an amount and send it. Verify the category total increases by that amount and the existing formatting, notes and totals survive. Never point a preview deployment at a live budget.

## How entries work

The month defaults to Pacific time and can be changed before sending. The year tabs, row labels and English month headers in row 2 must match `src/lib/expenses.ts`. The 2026 mortgage label preserves the workbook's original spelling. Months are grouped by quarter, skipping F, J and N. New years require explicit mappings. The server rejects unexpected labels and non-arithmetic formulas. It adds to the expense cell only, never the plan or goal.

Summit appends the amount and a zero-valued `N("summit:…")` receipt to the arithmetic formula. Retrying the same request leaves the total unchanged. Separate purchases of the same amount get different receipts. The receipt is visible to anyone who can read formulas. The unconfirmed entry remains in tab session storage, scoped to the signed-in user, until success or dismissal. Dismiss only after checking the sheet. If the tab is closed or receipts are manually removed, check the sheet before resubmitting.

The Convex lease serializes Summit sends for one deployment. The Apps Script lock also serializes writes at the sheet. It cannot lock out spreadsheet editors or other integrations. Avoid simultaneous manual edits to the target cell. If the write times out, wait for the 90-second lease to expire and use Retry. Do not edit or replace the receipt formula while a send is unresolved.

Run `sh tests/finance.sh` with Node 22+ and installed dependencies for offline tests.


## Visibility

Keep general link sharing in mind. Anyone able to view the spreadsheet can see the totals and may also see the individual additions in the formula bar. Summit does not change sharing settings. No workbook URL or Google key is needed by the browser. Never upload local env files or use real expense data in public test fixtures.

## Undo

Deploy the updated script to the existing web app URL before deploying Convex and the UI. Undo looks up the most recent Summit addition and asks the owner to confirm its amount, category and month. It works across devices from the first add on this script version. It is a single step, with no history stack. Cancel keeps the expense and any draft on the keypad.

Private script properties hold one receipt with the target, amount, cell type and formula fingerprints, plus the last 100 undone request IDs to reject late retries. The script verifies the receipt, sheet identity, layout and entire formula before restoring a blank, number or arithmetic formula. A mismatch stops the removal. Avoid manual edits while a send or removal is in flight. The script lock coordinates web app calls only. If a response is lost, check the cell before retrying.

## Sheet total and confirmation

The owner-only total action reads one allowlisted category and month, returning integer cents and whether the requested receipt is present. An empty input displays zero. A failed read leaves the total unavailable. The keypad refreshes on selection, after a write, on reconnect and when the refresh icon is tapped. Older responses are ignored. The comparison shows the prior displayed total and the new read, which can include concurrent changes. A matching receipt verifies a send even if the original response was lost. No automatic resubmission occurs.

Retry uses the same pending ID. Keep the tab open when offline. Closing it can clear the pending record. There is no durable outbox or dead-letter queue. A timeout alone does not mean a write failed. Check the sheet before dismissing or re-entering an unconfirmed expense.
