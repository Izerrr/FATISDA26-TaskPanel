import { describe, expect, it } from "vitest";
import { collectDueSoonReminders } from "../browser-notifications";

describe("collectDueSoonReminders", () => {
  const fixedNow = new Date("2026-12-07T08:00:00.000Z");

  it("triggers H-1, H-6, and H-24 reminders for upcoming non-DONE tasks", () => {
    const tasks = [
      {
        id: "t-h1",
        title: "Submit Kuis Fisika",
        status: "TODO" as const,
        dueDate: "2026-12-07T08:35:00.000Z", // +35m -> H-1
        course: { id: "c1", code: "FISI", name: "Fisika", prodi: "INFORMATIKA" as const, kelas: "B" as const, pjMatkulId: null },
      },
      {
        id: "t-h6",
        title: "Laporan Statistika",
        status: "IN_PROGRESS" as const,
        dueDate: "2026-12-07T12:00:00.000Z", // +4h -> H-6
        course: { id: "c2", code: "MK", name: "Statistika & Probabilitas", prodi: "INFORMATIKA" as const, kelas: "B" as const, pjMatkulId: null },
      },
      {
        id: "t-h24",
        title: "Tugas Kalkulus",
        status: "TODO" as const,
        dueDate: "2026-12-08T02:00:00.000Z", // +18h -> H-24
        course: null,
      },
      {
        id: "t-far",
        title: "Proyek Akhir",
        status: "TODO" as const,
        dueDate: "2026-12-12T08:00:00.000Z", // +5d -> none
        course: null,
      },
      {
        id: "t-done",
        title: "Sudah Beres",
        status: "DONE" as const,
        dueDate: "2026-12-07T08:20:00.000Z",
        course: null,
      },
      {
        id: "t-past",
        title: "Sudah Lewat",
        status: "TODO" as const,
        dueDate: "2026-12-07T07:00:00.000Z",
        course: null,
      },
    ];

    const reminders = collectDueSoonReminders(tasks, fixedNow, new Set(["t-h6:H-6"]));

    expect(reminders.map((r) => r.key)).toEqual(["t-h1:H-1", "t-h24:H-24"]);
    expect(reminders[0].body).toBe("[FIS] Submit Kuis Fisika");
    expect(reminders[0].tier).toBe("H-1");
    expect(reminders[1].body).toBe("Tugas Kalkulus");
    expect(reminders[1].tier).toBe("H-24");
  });
});
