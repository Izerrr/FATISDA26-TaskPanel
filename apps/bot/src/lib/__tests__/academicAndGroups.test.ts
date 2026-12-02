import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getProdiLabel, hasTaskPanelPrivilege, matchesAgamaCourse } from "../academic.js";
import { resolveCampusBuilding } from "../campusBuildings.js";
import { findStudentTeams, parseGroupCsvTab } from "../classGroups.js";

describe("academic, campusBuildings & classGroups helpers", () => {
  it("formats Prodi labels and evaluates privilege roles", () => {
    assert.equal(getProdiLabel("INFORMATIKA"), "Informatika (Surakarta)");
    assert.equal(getProdiLabel(null), "Belum Diatur");
    assert.equal(hasTaskPanelPrivilege(["STUDENT"]), false);
    assert.equal(hasTaskPanelPrivilege(["STUDENT", "PJ_MATKUL"]), true);
  });

  it("filters Agama courses accurately without blocking regular courses", () => {
    assert.equal(matchesAgamaCourse("Basis Data", "KRISTEN"), true);
    assert.equal(matchesAgamaCourse("Pendidikan Agama Islam", undefined), true);
    assert.equal(matchesAgamaCourse("Pendidikan Agama Kristen", undefined), false);
    assert.equal(matchesAgamaCourse("Pendidikan Agama Katholik", "KATOLIK"), true);
    assert.equal(matchesAgamaCourse("Pendidikan Agama Budha", "ALL"), true);
  });

  it("maps UNS campus room codes to building info and Google Maps links", () => {
    const b302 = resolveCampusBuilding("B302");
    assert.equal(b302?.code, "GEDUNG_B");
    assert.equal(b302?.floorHint, "Lantai 3");

    const pasca = resolveCampusBuilding("Pasca Lt. 4");
    assert.equal(pasca?.code, "PASCA");
    assert.equal(pasca?.floorHint, "Lantai 4");

    const online = resolveCampusBuilding("Zoom / Daring");
    assert.equal(online?.code, "ONLINE");
  });

  it("parses Google Sheets group CSV export and locates student teams", () => {
    const csv = [
      "Kelompok,NIM,Nama Mahasiswa,Peran,Topik,Link Dokumen",
      "Kelompok 1,L0126001,Budi Santoso,Ketua,AI Chatbot,https://docs.example.com/k1",
      "Kelompok 1,L0126002,Siti Aminah,Anggota,,",
      "Kelompok 2,L0126003,Andi Wijaya,Ketua,DBMS,https://docs.example.com/k2",
    ].join("\n");

    const tab = parseGroupCsvTab("Basis Data", "123", csv);
    assert.equal(tab.kind, "groups");
    assert.equal(tab.teams.length, 2);
    assert.equal(tab.teams[0].members.length, 2);
    assert.equal(tab.teams[0].members[0].role, "Ketua");

    const matches = findStudentTeams([tab], "L0126002", "Siti Aminah");
    assert.equal(matches.length, 1);
    assert.equal(matches[0].teamName, "Kelompok 1");
    assert.equal(matches[0].role, "Anggota");
  });
});
