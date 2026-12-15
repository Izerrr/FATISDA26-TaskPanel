import { describe, expect, it } from "vitest";
import {
  examGuidelineSettingKey,
  getExamNatureMeta,
  hasFilledExamGuideline,
  normalizeExamCourseKey,
  sanitizeExamGuidelineMap,
} from "../guidelines";

describe("exam guidelines helpers", () => {
  it("normalizes course keys and builds setting keys consistently", () => {
    expect(normalizeExamCourseKey("  Statistika   & Probabilitas ")).toBe("statistika & probabilitas");
    expect(examGuidelineSettingKey("UAS", "INFORMATIKA", 1, "B")).toBe(
      "exam_guidelines:UAS:INFORMATIKA:1:B",
    );
  });

  it("sanitizes stored guideline maps safely", () => {
    const clean = sanitizeExamGuidelineMap({
      "statistika & probabilitas": {
        courseName: " Statistika & Probabilitas ",
        natureType: "OPEN_BOOK",
        examFormat: " Open book ",
        materialScope: " Materi pasca-UTS ",
        equipmentNotes: " Laptop ",
        updatedByName: "PJ Matkul",
      },
      invalid: "bad-entry",
    });

    expect(Object.keys(clean)).toEqual(["statistika & probabilitas"]);
    expect(clean["statistika & probabilitas"].natureType).toBe("OPEN_BOOK");
    expect(clean["statistika & probabilitas"].examFormat).toBe("Open book");
    expect(hasFilledExamGuideline(clean["statistika & probabilitas"])).toBe(true);
    expect(getExamNatureMeta("OPEN_BOOK").shortLabel).toBe("Open Book");
  });

  it("marks blank PENDING entries as not yet filled", () => {
    expect(
      hasFilledExamGuideline({
        courseKey: "pai",
        courseName: "Pendidikan Agama Islam",
        natureType: "PENDING",
        examFormat: "",
        materialScope: "",
        equipmentNotes: "",
      }),
    ).toBe(false);
  });
});
