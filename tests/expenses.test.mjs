import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { categories, budgetMonth, destination, editAmount, toCents } from "../src/lib/expenses.js";
import {
  latestExpense,
  readExpenseCell,
  undoExpense,
  UndoConflict,
  postExpense,
  UnconfirmedWrite,
} from "../convex/expenseSheet.js";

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
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const code = readFileSync(new URL("../apps-script/Code.gs", import.meta.url), "utf8");
const url = "https://script.google.com/macros/s/mock/exec";
const secret = randomUUID();
const post = (expense) => postExpense("fixture", url, secret, expense);

function mockSheet(t, options = {}) {
  const data = {
    writes: 0,
    reads: 0,
    locked: false,
    formula: "",
    value: "",
    header: "April",
    label: "Groceries",
    row: 3,
    col: 7,
    ...options,
  };
  const formulas = new Map();
  const cell = {
    clearContent() {
      data.formula = "";
      data.value = "";
      data.writes++;
    },
    setValue(v) {
      data.formula = "";
      data.value = v;
      data.writes++;
    },
    getValue: () => data.value,
    getFormula: () => data.formula,
    isBlank: () => data.value === "" && !data.formula,
    isPartOfMerge: () => false,
    getA1Notation: () => String.fromCharCode(64 + data.col) + data.row,
    setFormula(f) {
      assert.equal(data.locked, true);
      data.writes++;
      if (data.formula) formulas.set(data.formula, data.value);
      data.formula = data.normalize ? f.replace(/4\.20\+/g, "4.2+") : f;
      data.value = formulas.get(f) ?? Number(data.value) + 4.2;
    },
  };
  const sheet = {
    getSheetId: () => data.tab ?? 1,
    getRange(row, col) {
      if (row === 2 && col === data.col) return { getValue: () => data.header };
      if (row === data.row && col === 1) return { getValue: () => data.label };
      assert.deepEqual([row, col], [data.row, data.col]);
      return cell;
    },
  };
  const props = { FINANCE_WEBHOOK_SECRET: secret, FINANCE_SHEET_ID: "fixture" };
  const run = runInNewContext(code + "\ndoPost", {
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => props[k],
        setProperty: (k, v) => {
          props[k] = v;
        },
        setProperties: (values) => Object.assign(props, values),
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          data.locked = true;
        },
        releaseLock: () => {
          data.locked = false;
        },
      }),
    },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (s) => ({ setMimeType: () => s }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256" },
      computeDigest: (alg, s) => createHash(alg).update(s).digest(),
      Charset: { UTF_8: "utf8" },
      computeHmacSha256Signature: (s, k) => createHmac("sha256", k).update(s).digest(),
      base64Encode: (b) => b.toString("base64"),
    },
    SpreadsheetApp: {
      flush: () => {},
      openById(id) {
        data.reads++;
        assert.equal(id, "fixture");
        return { getSheetByName: () => sheet };
      },
    },
  });
  data.handle = (contents) => JSON.parse(run({ postData: { contents } }));
  t.mock.method(globalThis, "fetch", async (u, req) => {
    assert.equal(u, url);
    assert.equal(req.method, "POST");
    assert.ok(!req.body.includes(secret));
    const receipt = data.handle(req.body);
    if (data.drop) {
      data.drop = false;
      throw Error("disconnect");
    }
    return Response.json(receipt);
  });
  return data;
}
test("January grocery, lost reply, retry and distinct identical purchase", async (t) => {
  const data = mockSheet(t, { header: "January", col: 3, drop: true });
  const january = { ...entry, period: "2027-01" };
  await assert.rejects(post(january), UnconfirmedWrite);
  assert.equal(data.value, 4.2);
  assert.equal(await post(january), "2027!C3");
  assert.equal(data.writes, 1);
  assert.equal(data.formula, '=4.20+N("summit:' + entry.requestId + '")');
  await post({ ...january, requestId: randomUUID() });
  assert.equal(data.value, 8.4);
  assert.equal(data.writes, 2);
  assert.equal(data.locked, false);
});
test("preserve formulas and numbers, refuse lookups and layout changes", async (t) => {
  const d = mockSheet(t, { formula: "=9.80+5", value: 14.8 });
  assert.equal(await post(entry), "2027!G3");
  assert.ok(d.formula.startsWith("=9.80+5+4.20+"));
  d.formula = "";
  d.value = 12;
  await post(entry);
  assert.ok(d.formula.startsWith("=12+4.20+"));
  d.formula = "=A2";
  await assert.rejects(post(entry));
  d.formula = "";
  d.header = "Plan";
  await assert.rejects(post(entry));
  d.header = "April";
  d.label = "Moved";
  await assert.rejects(post(entry));
  assert.equal(d.writes, 2);
  assert.equal(d.locked, false);
});
test("private labels must exist and match exactly", async (t) => {
  const key = "FINANCE_LABEL_2026_16",
    original = process.env[key];
  const d = mockSheet(t, { label: "Example", header: "December", row: 16, col: 17 });
  const custom = { ...entry, period: "2026-12", category: "Local dining" };
  try {
    delete process.env[key];
    await assert.rejects(post(custom), /missing/);
    process.env[key] = "Moved";
    await assert.rejects(post(custom));
    assert.equal(d.writes, 0);
    process.env[key] = "Example";
    assert.equal(await post(custom), "2026!Q16");
  } finally {
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  }
});
test("reject unsigned, stale, off-workbook and unsupported requests before sheet access", async (t) => {
  const d = mockSheet(t);
  assert.equal(d.handle("{}").ok, false);
  for (const override of [
    { time: Date.now() - 120000 },
    { id: "wrong" },
    { row: 9 },
    { cents: -1 },
    { period: "2027-13" },
  ]) {
    const body = JSON.stringify({
      ...entry,
      time: Date.now(),
      row: 3,
      label: "Groceries",
      id: "fixture",
      ...override,
    });
    const mac = createHmac("sha256", secret).update(body).digest("base64");
    assert.equal(d.handle(JSON.stringify({ body, mac })).ok, false);
  }
  await assert.rejects(postExpense("fixture", url, randomUUID(), entry));
  await assert.rejects(postExpense("fixture", "https://example.com", secret, entry));
  assert.equal(d.reads, 0);
});
test("wrong receipt or sign-in HTML cannot confirm a write", async (t) => {
  const f = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ok: true, requestId: entry.requestId, target: "2027!C3" }),
  );
  await assert.rejects(post(entry), UnconfirmedWrite);
  f.mock.mockImplementation(async () => new Response("<html>Sign in</html>"));
  await assert.rejects(post(entry), UnconfirmedWrite);
});

const last = () => latestExpense("fixture", url, secret);
const undo = (item = entry) => undoExpense("fixture", url, secret, item.requestId);
for (const initial of [
  { value: "", formula: "" },
  { value: 0, formula: "" },
  { value: 12.31, formula: "" },
  { value: 9, formula: "=9" },
  { value: 14.8, formula: "=9.8+5" },
]) {
  test("undo restores " + JSON.stringify(initial) + " and blocks a delayed retry", async (t) => {
    const d = mockSheet(t, { ...initial, normalize: true });
    assert.equal(await last(), null);
    await post(entry);
    assert.deepEqual(await last(), entry);
    d.drop = true;
    await assert.rejects(undo(), UnconfirmedWrite);
    await undo();
    assert.equal(await last(), null);
    await assert.rejects(post(entry));
    assert.equal(d.writes, 2);
    assert.equal(d.formula, initial.formula);
    assert.equal(d.value, initial.value);
    assert.equal(d.locked, false);
  });
}
test("a later entry invalidates an open confirmation, preserving the prior formula on undo", async (t) => {
  const d = mockSheet(t, { normalize: true });
  await post(entry);
  const first = d.formula;
  const second = { ...entry, requestId: randomUUID() };
  await post(second);
  await post(entry);
  assert.deepEqual(await last(), second);
  await assert.rejects(undo(), UndoConflict);
  assert.equal(d.value, 8.4);
  await undo(second);
  assert.equal(d.formula, first);
  assert.equal(d.value, 4.2);
  assert.equal(await last(), null);
  await assert.rejects(undo(), UndoConflict);
  assert.equal(d.writes, 3);
});
test("manual changes, sheet replacement, and moved rows prevent undo", async (t) => {
  const d = mockSheet(t, { value: 12 });
  await post(entry);
  const before = d.formula;
  d.formula = before.replace("12+", "10+2+");
  await assert.rejects(undo(), UndoConflict);
  d.formula = before;
  d.tab = 2;
  await assert.rejects(undo(), UndoConflict);
  d.tab = 1;
  d.label = "Home";
  await assert.rejects(undo());
  assert.equal(d.writes, 1);
  assert.equal(d.formula, before);
});
test("undo never sends an amount or coordinates and rejects an unrelated receipt", async (t) => {
  t.mock.method(globalThis, "fetch", async (_url, req) => {
    const data = JSON.parse(JSON.parse(req.body).body);
    assert.deepEqual(Object.keys(data).sort(), ["id", "op", "requestId", "time"]);
    assert.equal(data.op, "undo");
    return Response.json({ ok: true, undone: randomUUID() });
  });
  await assert.rejects(undo(), UnconfirmedWrite);
});

const read = (selection) => readExpenseCell("fixture", url, secret, selection);
test("read the existing value, verify after a lost reply, and re-read after undo", async (t) => {
  const d = mockSheet(t, { value: 52.18, header: "December", col: 17 });
  const dec = { ...entry, period: "2026-12" };
  assert.deepEqual(await read(dec), { total: 5218, matched: false });
  assert.equal(d.writes, 0);
  d.drop = true;
  await assert.rejects(post(dec), UnconfirmedWrite);
  assert.deepEqual(await read(dec), { total: 5638, matched: true });
  assert.deepEqual(await read({ ...dec, requestId: randomUUID() }), {
    total: 5638,
    matched: false,
  });
  assert.equal(d.writes, 1);
  await undo(dec);
  assert.deepEqual(await read(dec), { total: 5218, matched: false });
  assert.equal(d.writes, 2);
});
test("reading a blank, failed, or changed cell never writes or reports a fabricated zero", async (t) => {
  const d = mockSheet(t);
  const selection = { category: entry.category, period: entry.period };
  assert.deepEqual(await read(selection), { total: 0, matched: false });
  d.value = "#REF!";
  await assert.rejects(read(selection));
  d.value = 5;
  d.header = "Plan";
  await assert.rejects(read(selection));
  await assert.rejects(read({ ...selection, category: "constructor" }));
  await assert.rejects(read({ ...selection, period: "2027-00" }));
  d.header = "April";
  d.drop = true;
  await assert.rejects(read(selection));
  assert.equal(d.writes, 0);
});
test("reject an unrelated total response", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ok: true, total: 10, matched: true, target: "2027!C3" }),
  );
  await assert.rejects(read(entry));
});
