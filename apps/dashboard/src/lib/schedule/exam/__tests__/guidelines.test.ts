import { describe, expect, it } from "vitest";
import {
  detectRecapExamTypeFromText,
  examGuidelineSettingKey,
  getExamNatureMeta,
  hasFilledExamGuideline,
  inferExamNatureType,
  normalizeExamCourseKey,
  parseMasterExamGuidelinesText,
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

  it("parses full 7-course WhatsApp master recap preserving multi-line bullets and excluding outro", () => {
    const sampleMessage = `📋 *REKAP SISTEMATIKA & KETENTUAN UAS — INFORMATIKA KELAS B* 📋

Halo teman-teman PJ Matkul Informatika Kelas B! 👋

*1. Statistika & Probabilitas*
- Jadwal & Ruang: Senin, 14 Des 2026 | 07.30–10.00 WIB | B4-11
- Bentuk & Sifat Ujian: Open book / bebas catatan. Alur: Pengerjaan pertama (60 mnt) → remedial.
- Batasan Materi: Materi pasca-UTS.
- Catatan / Perlengkapan: Wajib laptop, boleh kalkulator.

*2. Pendidikan Agama Islam*
- Jadwal & Ruang: Senin, 14 Des 2026 | 10.15–12.00 WIB | Pasca 1304 (Lt.3)
- Bentuk & Sifat Ujian: 
- Batasan Materi: 
- Catatan / Perlengkapan: 

*3. Fisika*
- Jadwal & Ruang: Senin, 14 Des 2026 | 13.00–16.20 WIB | B.4.05 (Lab. Dasar Informatika 2)
- Bentuk & Sifat Ujian: *ONLINE*
- Batasan Materi: *Menunggu info dari dosen*
- Catatan / Perlengkapan: *Menunggu info dari dosen*

*4. Kalkulus I*
- Jadwal & Ruang: Rabu, 16 Des 2026 | 07.30–10.00 WIB | B.4.04 *(usahakan datang sebelum 07.30 WIB)*
- Bentuk & Sifat Ujian: Ujian tertulis luring (*offline*)
- Batasan Materi: Aplikasi Turunan, Integral Substitusi & Parsial
- Catatan / Perlengkapan: Diperbolehkan membawa *cheatsheet* 1 lembar TULIS TANGAN.

*5. Konsep Pemrograman*
- Jadwal & Ruang: Rabu, 16 Des 2026 | 13.00–14.45 WIB | UPT TIK Lt 3
- Bentuk & Sifat Ujian: Presentasi Proyek/Tugas Akhir
- Batasan Materi: -
- Catatan / Perlengkapan: Bagi yang belum presentasi, silahkan presentasi saat jadwal ujian berlangsung.

*6. Sistem Digital*
- Jadwal & Ruang: Kamis, 17 Des 2026 | 10.15–12.00 WIB | UPT TIK Lt 3
- Bentuk & Sifat Ujian: Close book
- Batasan Materi: Materi pasca UTS
- Catatan / Perlengkapan: Tidak diperbolehkan membawa catatan/cheatsheet

*7. Bahasa Indonesia*
- Jadwal & Ruang: Kamis, 17 Des 2026 | 07.30–09.15 WIB | B.4.05 *(Tanpa pertemuan di kelas)*
- Bentuk & Sifat Ujian: Penugasan proyek akhir berupa luaran artikel ilmiah
- Batasan Materi: Penyusunan artikel ilmiah sesuai template
- Catatan / Perlengkapan:
  - *Pengumpulan Digital:* Unggah 4 berkas final.
  - *Pengumpulan Fisik:* Print A4, jepit paperclip.

*(Jika ada mata kuliah yang belum ada info dari dosen, boleh diisi "Menunggu info dosen" dulu ya).*
Terima kasih banyak atas kerja sama dan bantuannya, teman-teman! 🙏✨`;

    const parsed = parseMasterExamGuidelinesText(sampleMessage, [
      "Statistika & Probabilitas",
      "Pendidikan Agama Islam",
      "Fisika",
      "Kalkulus I",
      "Konsep Pemrograman",
      "Sistem Digital",
      "Bahasa Indonesia",
    ]);

    expect(parsed).toHaveLength(7);
    expect(parsed[0].natureType).toBe("OPEN_BOOK");
    expect(parsed[0].matchedCourseName).toBe("Statistika & Probabilitas");
    expect(parsed[1].natureType).toBe("PENDING");
    expect(parsed[1].examFormat).toBe("");
    expect(parsed[2].natureType).toBe("ONLINE");
    expect(parsed[2].examFormat).toBe("ONLINE");
    expect(parsed[3].natureType).toBe("OPEN_BOOK");
    expect(parsed[3].scheduleNote).toBe("usahakan datang sebelum 07.30 WIB");
    expect(parsed[4].natureType).toBe("PRESENTATION");
    expect(parsed[5].natureType).toBe("CLOSE_BOOK");
    expect(parsed[6].natureType).toBe("PROJECT");
    expect(parsed[6].equipmentNotes).toContain("Pengumpulan Digital:");
    expect(parsed[6].equipmentNotes).toContain("Pengumpulan Fisik:");
    expect(parsed[6].equipmentNotes).not.toContain("Terima kasih banyak");
    expect(inferExamNatureType("Close book", "")).toBe("CLOSE_BOOK");
    expect(detectRecapExamTypeFromText(sampleMessage)).toBe("UAS");
    expect(
      detectRecapExamTypeFromText("📋 *REKAP SISTEMATIKA & KETENTUAN UTS — INFORMATIKA KELAS B*"),
    ).toBe("UTS");
  });
});
