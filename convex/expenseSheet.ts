import { destination, type Expense } from "../src/lib/expenses";

type Value = { numberValue?: number; formulaValue?: string; stringValue?: string };
type Cell = { userEnteredValue?: Value; effectiveValue?: Value };
type Grid = {
  properties: { sheetId: number; title: string };
  data?: { rowData?: { values?: Cell[] }[] }[];
};

export function addition(cell: Cell, entry: Expense) {
  const previous = cell.userEnteredValue;
  const value = cell.effectiveValue?.numberValue;
  if (!previous && cell.effectiveValue) throw new Error("Calculated cell");
  if (
    previous &&
    (!Number.isFinite(value) || (previous.numberValue === undefined && !previous.formulaValue))
  ) {
    throw new Error("Unexpected expense cell");
  }
  // N(text) contributes zero. Keep a retry marker in the same atomic write as the
  // amount so even a lost HTTP response cannot cause a second addition.
  const marker = 'N("summit:' + entry.requestId + '")';
  const formula = previous?.formulaValue;
  if (formula?.includes(marker)) return null;
  const amount = (entry.cents / 100).toFixed(2);
  let base = previous?.numberValue?.toString();
  if (formula) {
    // The budget uses arithmetic expressions. Never rewrite a lookup or array.
    const body = formula.replace(/^=/, "");
    if (!/^[\d.+*/()\s-]+$/.test(body.replace(/N\("summit:[a-f0-9-]{36}"\)/g, "0"))) {
      throw new Error("Unsupported budget formula");
    }
    base = body;
  }
  return "=" + (base ? base + "+" : "") + amount + "+" + marker;
}

export class UnconfirmedWrite extends Error {}

export async function postExpense(id: string, token: string, entry: Expense) {
  const { year, header, column, row, cell } = destination(entry);
  // The two custom row labels can include a location or organization name.
  // Verify exact matches on the server without putting either in the bundle.
  const expectedLabel =
    year === "2026" && (row === 16 || row === 21)
      ? process.env["FINANCE_LABEL_2026_" + row]
      : entry.category;
  if (!expectedLabel) throw new Error("Private label missing");
  const url = "https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(id);
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const params = new URLSearchParams({
    ranges: "'" + year + "'!A1:Q22",
    fields:
      "sheets(properties(sheetId,title),data(rowData(values(userEnteredValue,effectiveValue))))",
  });
  const result = await fetch(url + "?" + params, { headers, signal: AbortSignal.timeout(12000) });
  if (!result.ok) throw new Error("Cannot read budget");
  const sheet: Grid = (await result.json()).sheets[0];
  const rows = sheet.data?.[0]?.rowData;
  const col = column.charCodeAt(0) - 65;
  if (
    sheet.properties.title !== year ||
    rows?.[1]?.values?.[col]?.effectiveValue?.stringValue !== header ||
    rows[row - 1]?.values?.[0]?.effectiveValue?.stringValue !== expectedLabel
  ) {
    throw new Error("Budget layout changed");
  }
  const formulaValue = addition(rows[row - 1].values?.[col] ?? {}, entry);
  if (formulaValue) {
    const response = await fetch(url + ":batchUpdate", {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        requests: [
          {
            updateCells: {
              start: { sheetId: sheet.properties.sheetId, rowIndex: row - 1, columnIndex: col },
              rows: [{ values: [{ userEnteredValue: { formulaValue } }] }],
              fields: "userEnteredValue",
            },
          },
        ],
      }),
    }).catch(() => {
      throw new UnconfirmedWrite();
    });
    if (response.status >= 500 || response.status === 408) throw new UnconfirmedWrite();
    if (!response.ok) throw new Error("Could not update sheet");
  }
  return year + "!" + cell;
}
