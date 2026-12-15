import { describe, expect, it } from "vitest";
import { combineAndDeduplicateCourses } from "../normalize-courses";

describe("combineAndDeduplicateCourses", () => {
  it("merges truncated schedule names like 'Statistika & Proba...' into existing canonical DB courses", () => {
    const result = combineAndDeduplicateCourses({
      dbCourses: [
        {
          id: "course-stat",
          code: "STAT",
          name: "Statistika & Probabilitas",
          prodi: "INFORMATIKA",
          kelas: null,
          pjMatkulId: null,
          schedules: [],
          _count: { tasks: 2, vaults: 1, discussions: 0 },
        },
        {
          id: "course-or",
          code: "OR",
          name: "Olahraga",
          prodi: "INFORMATIKA",
          kelas: null,
          pjMatkulId: null,
          schedules: [],
        },
      ],
      activeSchedules: [
        {
          courseId: null,
          courseName: "Statistika & Proba...",
          day: 2,
          startTime: "13:00",
          endTime: "14:45",
          room: "Pasca 1304",
          lecturer: null,
        },
      ],
      targetProdi: "INFORMATIKA",
      targetKelas: "B",
    });

    const statCourses = result.filter((c) => c.name.toLowerCase().includes("statistika"));
    expect(statCourses).toHaveLength(1);
    expect(statCourses[0]).toMatchObject({
      id: "course-stat",
      code: "STAT",
      name: "Statistika & Probabilitas",
    });
    expect(statCourses[0].schedules).toHaveLength(1);
    expect(statCourses[0].schedules[0].startTime).toBe("13:00");
  });

  it("deduplicates duplicate DB rows where one has legacy truncated name and another has clean name", () => {
    const result = combineAndDeduplicateCourses({
      dbCourses: [
        {
          id: "course-trunc",
          code: "MK",
          name: "Statistika & Proba...",
          prodi: "INFORMATIKA",
          kelas: "B",
          pjMatkulId: null,
          schedules: [
            { day: 3, startTime: "13:00", endTime: "14:45", room: "B4-11", lecturer: null },
          ],
          _count: { tasks: 0, vaults: 0, discussions: 0 },
        },
        {
          id: "course-clean",
          code: "STAT",
          name: "Statistika & Probabilitas",
          prodi: "INFORMATIKA",
          kelas: "B",
          pjMatkulId: "pj-1",
          schedules: [],
          _count: { tasks: 3, vaults: 1, discussions: 1 },
        },
      ],
      activeSchedules: [],
      targetProdi: "INFORMATIKA",
      targetKelas: "B",
    });

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("course-clean");
    expect(result[0].name).toBe("Statistika & Probabilitas");
    expect(result[0].code).toBe("STAT");
    expect(result[0].schedules).toHaveLength(1);
  });

  it("cleans truncated names for schedule-only courses without DB Course rows", () => {
    const result = combineAndDeduplicateCourses({
      dbCourses: [],
      activeSchedules: [
        {
          courseId: null,
          courseName: "Statistika & Proba...",
          day: 3,
          startTime: "13:00",
          endTime: "14:45",
          room: "Pasca 1304 (Lt.3)",
          lecturer: null,
        },
      ],
      targetProdi: "INFORMATIKA",
      targetKelas: "B",
    });

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("Statistika & Probabilitas");
    expect(result[0].code).toBe("STAT");
    expect(result[0].id).toBe("sched-Statistika%20%26%20Probabilitas");
  });
});
