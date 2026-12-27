// Standalone Apps Script web app. Never put spreadsheet IDs or secrets in source.
function doPost(e) {
  let result = { ok: false };
  try {
    const props = PropertiesService.getScriptProperties();
    const secret = props.getProperty("FINANCE_WEBHOOK_SECRET");
    const id = props.getProperty("FINANCE_SHEET_ID");
    if (!id || !secret || secret.length < 32 || e.postData.contents.length > 4096) throw Error();
    const { body, mac } = JSON.parse(e.postData.contents);
    if (typeof body !== "string" || typeof mac !== "string") throw Error();
    const expected = Utilities.base64Encode(
      Utilities.computeHmacSha256Signature(body, secret, Utilities.Charset.UTF_8)
    );
    if (mac.length !== expected.length) throw Error();
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) mismatch |= mac.charCodeAt(i) ^ expected.charCodeAt(i);
    if (mismatch) throw Error();
    const entry = JSON.parse(body);
    if (entry.id !== id || !Number.isSafeInteger(entry.time) || Math.abs(Date.now() - entry.time) > 60000) throw Error();
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      result = dispatch_(props, id, entry);
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    // Never return sheet contents, private labels, or execution details to callers.
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

// Keep one receipt in private script properties, never a copy of the sheet.
function dispatch_(props, id, entry) {
  if (entry.op === "read") {
    const { cell, year } = expenseCell_(id, entry);
    const value = cell.getValue();
    if (!Number.isFinite(value) && !(value === "" && cell.isBlank())) throw Error();
    const total = Math.round(Number(value) * 100);
    if (!Number.isSafeInteger(total)) throw Error();
    // An exact receipt can resolve a missing reply. The total alone cannot.
    const matched = !!entry.requestId && cell.getFormula().includes('N("summit:' + entry.requestId + '")');
    return { ok: true, target: year + "!" + cell.getA1Notation(), total, matched };
  }
  const last = JSON.parse(props.getProperty("LAST_EXPENSE") || "null");
  const current = last && last.id === id ? last : null;
  if (entry.op === "last") {
    const receipt = current ? { requestId: current.requestId, period: current.period,
      cents: current.cents, row: current.row } : null;
    return { ok: true, receipt };
  }
  const undone = JSON.parse(props.getProperty("UNDONE_IDS") || "[]");
  if (entry.op === "undo") {
    const requestId = entry.requestId;
    if (undone.includes(requestId)) return { ok: true, undone: requestId };
    if (!current || current.requestId !== requestId) return { ok: false, conflict: true };
    return updateCell_(props, id, current, undone);
  }
  if (entry.op !== undefined || undone.includes(entry.requestId)) throw Error();
  return updateCell_(props, id, entry, null);
}

function fingerprint_(formula) {
  return Utilities.base64Encode(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, formula, Utilities.Charset.UTF_8
  ));
}

function expenseCell_(id, entry) {
  const { period, row, label } = entry;
  const allowed = {
    "2026": [3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 18, 20, 21, 22],
    "2027": [3, 4, 5, 6, 7, 8, 11, 12, 13, 22]
  };
  if (typeof period !== "string" || !/^202[67]-(0[1-9]|1[0-2])$/.test(period) ||
      typeof label !== "string" || !label.trim()) throw Error();
  const year = period.slice(0, 4);
  if (!allowed[year].includes(row)) throw Error();
  const month = Number(period.slice(5)) - 1;
  const header = "January February March April May June July August September October November December".split(" ")[month];
  const col = 3 + month + Math.floor(month / 3);
  const sheet = SpreadsheetApp.openById(id).getSheetByName(year);
  if (!sheet || sheet.getRange(2, col).getValue() !== header ||
      sheet.getRange(row, 1).getValue() !== label) throw Error();
  const cell = sheet.getRange(row, col);
  if (cell.isPartOfMerge()) throw Error();
  return { cell, sheet, year };
}

function updateCell_(props, id, entry, undone) {
  const { period, row, label, cents, requestId } = entry;
  if (typeof requestId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requestId) ||
      !Number.isSafeInteger(cents) || cents < 1 || cents > 999999999) throw Error();
  const { cell, sheet, year } = expenseCell_(id, entry);
  const value = cell.getValue();
  const formula = cell.getFormula();
  const marker = 'N("summit:' + requestId + '")';
  if (undone) {
    // Never accept a caller-supplied cell or replacement value. Check the entire
    // post-write formula, including the prefix, before peeling off the receipt.
    const suffix = "+" + marker;
    if (sheet.getSheetId() !== entry.tab || !formula.endsWith(suffix) ||
        fingerprint_(formula) !== entry.digest || !Number.isFinite(value))
      return { ok: false, conflict: true };
    const body = formula.slice(1, -suffix.length);
    const split = body.lastIndexOf("+");
    const prior = split < 0 ? "" : body.slice(0, split);
    if (Number(body.slice(split + 1)) !== cents / 100 ||
        fingerprint_(prior) !== entry.prefix) return { ok: false, conflict: true };
    if (entry.kind === "blank" && prior === "") cell.clearContent();
    else if (entry.kind === "number" && prior && Number.isFinite(Number(prior))) cell.setValue(Number(prior));
    else if (entry.kind === "formula" && prior) cell.setFormula("=" + prior);
    else throw Error();
    SpreadsheetApp.flush();
    const restored = cell.getValue();
    if (entry.kind === "blank" ? !cell.isBlank() :
        (!Number.isFinite(restored) || Math.abs(value - cents / 100 - restored) > 0.00001 ||
          cell.getFormula() !== (entry.kind === "formula" ? "=" + prior : ""))) throw Error();
    props.setProperties({ LAST_EXPENSE: "null", UNDONE_IDS: JSON.stringify([requestId].concat(undone).slice(0, 100)) });
    return { ok: true, undone: requestId };
  }
  if (formula || value !== "") {
    if (!Number.isFinite(value)) throw Error();
  } else if (!cell.isBlank()) throw Error();
  const base = formula ? formula.slice(1) : String(value);
  if (formula && !/^[\d.+*/()\s-]+$/.test(base.replace(/N\("summit:[a-f0-9-]{36}"\)/g, "0"))) throw Error();
  if (!formula.includes(marker)) {
    const next = "=" + (base ? base + "+" : "") + (cents / 100).toFixed(2) + "+" + marker;
    cell.setFormula(next);
    SpreadsheetApp.flush();
    const after = cell.getValue();
    const written = cell.getFormula();
    if (!written.endsWith("+" + marker) || !Number.isFinite(after) ||
        Math.abs(after - (Number(value) + cents / 100)) > 0.00001) throw Error();
    props.setProperty("LAST_EXPENSE", JSON.stringify({
      id, tab: sheet.getSheetId(), period, row, label, cents, requestId,
      kind: formula ? "formula" : value === "" ? "blank" : "number",
      prefix: fingerprint_(base), digest: fingerprint_(written)
    }));
  }
  return { ok: true, requestId, target: year + "!" + cell.getA1Notation() };
}
