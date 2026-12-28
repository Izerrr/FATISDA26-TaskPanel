import { describe, expect, it } from "vitest";
import { parseSemesterParam, resolveSemesterFallback } from "../semester-shared";

describe("semester helpers", () => {
  it("parses valid semester parameters 1..8", () => {
    expect(parseSemesterParam("1")).toBe(1);
    expect(parseSemesterParam("2")).toBe(2);
    expect(parseSemesterParam(8)).toBe(8);
    expect(parseSemesterParam(" 4 ")).toBe(4);
  });

  it("rejects out-of-range or invalid semester values", () => {
    expect(parseSemesterParam("0")).toBeNull();
    expect(parseSemesterParam("9")).toBeNull();
    expect(parseSemesterParam("abc")).toBeNull();
    expect(parseSemesterParam("")).toBeNull();
    expect(parseSemesterParam(null)).toBeNull();
    expect(parseSemesterParam(undefined)).toBeNull();
  });

  it("resolves priority: requested > userSemester > activeSemester > 1", () => {
    expect(resolveSemesterFallback(2, 1, 3)).toBe(1);
    expect(resolveSemesterFallback(2, null, 3)).toBe(2);
    expect(resolveSemesterFallback(null, null, 3)).toBe(3);
    expect(resolveSemesterFallback(null, "invalid" as unknown as number, 2)).toBe(2);
    expect(resolveSemesterFallback(null, null, 0)).toBe(1);
  });
});
