import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractBulletSubtasks, parseTaskNaturalLanguage, type ParserCourse } from "../aiTaskParser.js";

const SAMPLE_COURSES: ParserCourse[] = [
  { id: "c1", code: "IF201", name: "Basis Data" },
  { id: "c2", code: "IF102", name: "Algoritma dan Pemrograman" },
  { id: "c3", code: "SD105", name: "Statistika dan Probabilitas" },
];

// Fixed reference: Wednesday, Dec 2, 2026 at 10:00 WIB (= 03:00 UTC)
const FIXED_NOW = new Date("2026-12-02T03:00:00.000Z");

describe("aiTaskParser", () => {
  it("extracts course, scope, WIB time, and tomorrow date cleanly", () => {
    const res = parseTaskNaturalLanguage(
      "Kerjakan laporan ERD Basdat besok jam 8 malam tugas kelas",
      SAMPLE_COURSES,
      FIXED_NOW,
    );

    assert.equal(res.courseId, "c1");
    assert.equal(res.courseCode, "IF201");
    assert.equal(res.scope, "CLASS");
    assert.equal(res.dueDateInput, "2026-12-03 20:00");
    assert.equal(res.dueDate.toISOString(), "2026-12-03T13:00:00.000Z");
    assert.ok(res.title.toLowerCase().includes("erd"));
  });

  it("prioritizes GROUP scope and parses explicit Indonesian months", () => {
    const res = parseTaskNaturalLanguage(
      "Presentasi kerja kelompok Alpro tanggal 15 desember jam 13:30",
      SAMPLE_COURSES,
      FIXED_NOW,
    );

    assert.equal(res.courseId, "c2");
    assert.equal(res.scope, "GROUP");
    assert.equal(res.dueDateInput, "2026-12-15 13:30");
  });

  it("extracts bullet-point and numbered lines into subtasks", () => {
    const message = [
      "Final Project Statistika lusa jam 23:59 kelompok",
      "- Kumpulkan dataset CSV",
      "2. Buat notebook regresi",
      "* Susun slide presentasi",
    ].join("\n");

    const subtasks = extractBulletSubtasks(message);
    assert.deepEqual(subtasks, [
      "Kumpulkan dataset CSV",
      "Buat notebook regresi",
      "Susun slide presentasi",
    ]);

    const parsed = parseTaskNaturalLanguage(message, SAMPLE_COURSES, FIXED_NOW);
    assert.equal(parsed.courseId, "c3");
    assert.equal(parsed.subtasks.length, 3);
    assert.equal(parsed.dueDateInput, "2026-12-04 23:59");
  });
});
