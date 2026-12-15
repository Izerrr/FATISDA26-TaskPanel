import { describe, expect, it } from "vitest";
import { cleanCourseName, formatCourseCode, generateCourseCode } from "../course-code";

describe("course-code abbreviations", () => {
  it("generates readable Indonesian campus codes for core FATISDA courses", () => {
    expect(generateCourseCode("Fisika")).toBe("FIS");
    expect(generateCourseCode("Statistika & Probabilitas")).toBe("STAT");
    expect(generateCourseCode("Kalkulus I")).toBe("KALK1");
    expect(generateCourseCode("Kalkulus II")).toBe("KALK2");
    expect(generateCourseCode("Bahasa Indonesia")).toBe("BINDO");
    expect(generateCourseCode("Konsep Pemrograman")).toBe("KONPRO");
    expect(generateCourseCode("Algoritma dan Pemrograman")).toBe("ALPRO");
    expect(generateCourseCode("Pendidikan Agama Islam")).toBe("PAI");
  });

  it("upgrades legacy awkward auto-codes in display while preserving official SIAKAD codes", () => {
    expect(formatCourseCode("FISI", "Fisika")).toBe("FIS");
    expect(formatCourseCode("MK", "Statistika & Probabilitas")).toBe("STAT");
    expect(formatCourseCode("KI", "Kalkulus I")).toBe("KALK1");
    expect(formatCourseCode("BI", "Bahasa Indonesia")).toBe("BINDO");

    // Official codes containing alphanumeric numbering remain untouched
    expect(formatCourseCode("IF201", "Basis Data")).toBe("IF201");
    expect(formatCourseCode("INF101", "Fisika Dasar")).toBe("INF101");
  });

  it("produces clean fallback codes for unknown multi-word courses", () => {
    expect(generateCourseCode("Keamanan Sistem Informasi")).toBe("KSI");
    expect(generateCourseCode("Grafika Komputer")).toBe("GRAKOM");
  });

  it("expands truncated spreadsheet course names and aliases cleanly", () => {
    expect(cleanCourseName("Statistika & Proba...")).toBe("Statistika & Probabilitas");
    expect(cleanCourseName("statistika & proba...")).toBe("Statistika & Probabilitas");
    expect(cleanCourseName("Statistika & Prob...")).toBe("Statistika & Probabilitas");
    expect(cleanCourseName("Pemrograman Berori...")).toBe("Pemrograman Berorientasi Objek");
    expect(cleanCourseName("Sisdig")).toBe("Sistem Digital");
  });
});
