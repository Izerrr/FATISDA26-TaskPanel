import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getWibDayBounds, parseWibDeadline } from "../dateParser.js";

describe("dateParser", () => {
  it("parses ISO and Indonesian dates strictly in WIB (UTC+7)", () => {
    const iso = parseWibDeadline("2026-12-05 23:59");
    assert.ok(iso instanceof Date);
    // 23:59 WIB on Dec 5 = 16:59 UTC on Dec 5
    assert.equal(iso.toISOString(), "2026-12-05T16:59:00.000Z");

    const idFmt = parseWibDeadline("06/12/2026 08:30");
    assert.ok(idFmt instanceof Date);
    assert.equal(idFmt.toISOString(), "2026-12-06T01:30:00.000Z");
  });

  it("parses relative WIB deadlines (hari ini / besok / lusa)", () => {
    const todayDefault = parseWibDeadline("hari ini");
    const besokMorning = parseWibDeadline("besok 09:00");
    const lusa = parseWibDeadline("lusa");

    assert.ok(todayDefault && besokMorning && lusa);
    // 09:00 WIB -> 02:00 UTC
    assert.equal(besokMorning.getUTCHours(), 2);
    assert.equal(besokMorning.getUTCMinutes(), 0);
    assert.ok(lusa.getTime() > todayDefault.getTime());
  });

  it("returns null on empty or invalid input", () => {
    assert.equal(parseWibDeadline(""), null);
    assert.equal(parseWibDeadline(null), null);
    assert.equal(parseWibDeadline("bukan tanggal valid"), null);
  });

  it("computes WIB day bounds covering exact 24h minus 1ms", () => {
    const bounds = getWibDayBounds(0);
    assert.equal(bounds.endUtc.getTime() - bounds.startUtc.getTime(), 24 * 60 * 60 * 1000 - 1);
    assert.ok(bounds.isoDayOfWeek >= 1 && bounds.isoDayOfWeek <= 7);
    // Start of WIB day in UTC must always be 17:00 UTC of previous calendar day
    assert.equal(bounds.startUtc.getUTCHours(), 17);
    assert.equal(bounds.startUtc.getUTCMinutes(), 0);
  });
});
