import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getAuthorizedGuildIds, isAuthorizedGuild } from "../roles.js";
import { normalizeSafeHttpUrl } from "../academic.js";
import { parseWibDeadline } from "../dateParser.js";

describe("bot security & input validation helpers", () => {
  it("fails closed when authorized guild env is unset and enforces guild allowlist", () => {
    assert.deepEqual(getAuthorizedGuildIds({} as NodeJS.ProcessEnv), []);
    assert.equal(isAuthorizedGuild("1234567890", {} as NodeJS.ProcessEnv), false);

    const env = {
      DISCORD_GUILD_ID: "111",
      DISCORD_ALLOWED_GUILD_IDS: "222, 333",
    } as unknown as NodeJS.ProcessEnv;
    assert.deepEqual(getAuthorizedGuildIds(env), ["111", "222", "333"]);
    assert.equal(isAuthorizedGuild("111", env), true);
    assert.equal(isAuthorizedGuild("333", env), true);
    assert.equal(isAuthorizedGuild("999", env), false);
    assert.equal(isAuthorizedGuild(null, env), false);
  });

  it("rejects dangerous URL schemes and embedded credentials in normalizeSafeHttpUrl", () => {
    assert.equal(normalizeSafeHttpUrl("https://drive.google.com/file/d/123"), "https://drive.google.com/file/d/123");
    assert.equal(normalizeSafeHttpUrl("https://user:pass@evil.example/path"), null);
    assert.equal(normalizeSafeHttpUrl("javascript:alert(1)"), null);
    assert.equal(normalizeSafeHttpUrl("//evil.example"), null);
  });

  it("rejects impossible calendar dates and out-of-range clock times in parseWibDeadline", () => {
    assert.equal(parseWibDeadline("2026-02-31 10:00"), null);
    assert.equal(parseWibDeadline("31/02/2026 10:00"), null);
    assert.equal(parseWibDeadline("2026-13-01 10:00"), null);
    assert.equal(parseWibDeadline("besok 25:00"), null);
    assert.equal(parseWibDeadline("hari ini 12:75"), null);
  });
});
