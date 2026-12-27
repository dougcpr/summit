import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { categories, budgetMonth, destination, editAmount, toCents } from "../src/lib/expenses.js";
import { addition, postExpense, UnconfirmedWrite } from "../convex/expenseSheet.js";

const entry = { period: "2027-04", category: "Groceries", cents: 420, requestId: randomUUID() };
test("decimal keyboard, backspace, leading zero and cents precision", () => {
  const type = (keys) => keys.reduce(editAmount, "");
  assert.equal(type(["4", ".", "2", "1", "Backspace", "0", ".", "8"]), "4.20");
  assert.equal(toCents(type([".", "0", "9"])), 9);
  assert.equal(toCents("4.2"), 420);
  assert.equal(type(["0", "0", "3", "Clear"]), "");
});
test("Pacific rollover, exact category and quarter separators", () => {
  assert.equal(budgetMonth(new Date("2027-01-01T07:59Z")), "2026-12");
  assert.equal(budgetMonth(new Date("2027-01-01T08:00Z")), "2027-01");
  for (const [year, targets] of Object.entries(categories))
    for (const [category, row] of Object.entries(targets))
      for (let i = 0; i < 12; i++) {
        const period = year + "-" + String(i + 1).padStart(2, "0");
        assert.equal(
          destination({ ...entry, period, category }).cell,
          String.fromCharCode(67 + i + Math.floor(i / 3)) + row,
        );
      }
  assert.equal(destination({ ...entry, category: "Mortgage" }).cell, "G6");
  for (const bad of [
    { period: "2027-13" },
    { category: "Mortgage plan" },
    { category: "Car purchases" },
    { category: "Major housing" },
    { category: "constructor" },
    { cents: 0 },
    { cents: -1 },
    { cents: 0.5 },
    { requestId: "invalid" },
  ])
    assert.throws(() => destination({ ...entry, ...bad }));
});
test("preserves formulas, blank cells and numbers, refuses calculated cells", () => {
  assert.match(addition({}, entry), /^=4\.20\+N/);
  const num = { numberValue: 12 };
  assert.match(addition({ userEnteredValue: num, effectiveValue: num }, entry), /^=12\+4\.20/);
  assert.throws(() => addition({ effectiveValue: num }, entry));
  assert.throws(() =>
    addition({ effectiveValue: num, userEnteredValue: { formulaValue: "=A2" } }, entry),
  );
});
test("lost write response, retry and two separate identical grocery purchases", async (t) => {
  const rows = Array.from({ length: 22 }, () => ({ values: [] }));
  const label = (stringValue) => ({ effectiveValue: { stringValue } });
  rows[1].values[6] = label("April");
  rows[2].values[0] = label("Groceries");
  const target = (rows[2].values[6] = {
    userEnteredValue: { formulaValue: "=9.80+5" },
    effectiveValue: { numberValue: 14.8 },
  });
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (!opts.method)
      return Response.json({
        sheets: [{ properties: { title: "2027", sheetId: 7 }, data: [{ rowData: rows }] }],
      });
    assert.match(url, /:batchUpdate$/);
    const { start, fields, rows: changes } = JSON.parse(opts.body).requests[0].updateCells;
    assert.deepEqual(start, { sheetId: 7, rowIndex: 2, columnIndex: 6 });
    assert.equal(fields, "userEnteredValue");
    target.userEnteredValue = changes[0].values[0].userEnteredValue;
    if (++writes === 1) throw new Error("disconnect");
    return Response.json({});
  });
  const post = (expense) => postExpense("fixture", "fake", expense);
  await assert.rejects(post(entry), UnconfirmedWrite);
  assert.equal(await post(entry), "2027!G3");
  assert.equal(writes, 1);
  assert.ok(target.userEnteredValue.formulaValue.startsWith("=9.80+5+4.20+"));
  await post({ ...entry, requestId: randomUUID() });
  assert.equal(writes, 2);
  rows[2].values[0] = label("Moved");
  await assert.rejects(post(entry), /layout/);
  assert.equal(writes, 2);
});

test("custom rows require an exact private label and fail closed", async (t) => {
  const key = "FINANCE_LABEL_2026_16";
  const original = process.env[key];
  const custom = { ...entry, period: "2026-12", category: "Local dining" };
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (_url, opts) => {
    if (opts.method) {
      writes++;
      return Response.json({});
    }
    const rows = Array.from({ length: 16 }, () => ({ values: [] }));
    rows[1].values[16] = { effectiveValue: { stringValue: "December" } };
    rows[15].values[0] = { effectiveValue: { stringValue: "Private example" } };
    return Response.json({
      sheets: [{ properties: { title: "2026", sheetId: 1 }, data: [{ rowData: rows }] }],
    });
  });
  try {
    delete process.env[key];
    await assert.rejects(postExpense("fixture", "fake", custom), /missing/);
    process.env[key] = "Changed";
    await assert.rejects(postExpense("fixture", "fake", custom), /layout/);
    assert.equal(writes, 0);
    process.env[key] = "Private example";
    assert.equal(await postExpense("fixture", "fake", custom), "2026!Q16");
    assert.equal(writes, 1);
  } finally {
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  }
});
