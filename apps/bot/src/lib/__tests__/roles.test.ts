import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  hasEffectiveRoleMappings,
  mapDiscordMemberKelas,
  mapDiscordMemberProdi,
  mapDiscordMemberRoles,
  resolveEffectiveRolesConfig,
  resolveMentionRoleFromConfig,
} from "../roles.js";

describe("roles config & mappers", () => {
  const sampleCfg = resolveEffectiveRolesConfig(
    {
      admin: "role_admin",
      pjKelas: "role_pjk",
      informatika: "role_if",
      sainsData: "role_sd",
      psdkuKebumen: "role_psdku",
      kelas: { A: "role_kls_a", B: "role_kls_b" },
      prodiKelas: { INFORMATIKA_B: "role_if_b", SAINS_DATA_A: "role_sd_a" },
    },
    {} as NodeJS.ProcessEnv,
  );

  it("detects effective role mappings and maps permission tiers", () => {
    assert.equal(hasEffectiveRoleMappings(sampleCfg), true);
    assert.deepEqual(mapDiscordMemberRoles(["role_if", "role_pjk"], false, sampleCfg), ["PJ_KELAS"]);
    assert.deepEqual(mapDiscordMemberRoles([], true, sampleCfg), ["OWNER"]);
    assert.deepEqual(mapDiscordMemberRoles([], false, sampleCfg), ["STUDENT"]);
  });

  it("maps Prodi and Kelas from universal or combined roles without misinferring shared class roles", () => {
    assert.equal(mapDiscordMemberProdi(["role_sd"], sampleCfg), "SAINS_DATA");
    // Universal Kelas role alone must NOT guess Prodi even if mistakenly aliased in prodiKelas
    const sharedLeakCfg = resolveEffectiveRolesConfig(
      {
        kelas: { A: "role_kls_a" },
        prodiKelas: { INFORMATIKA_A: "role_kls_a" },
      },
      {} as NodeJS.ProcessEnv,
    );
    assert.equal(mapDiscordMemberProdi(["role_kls_a"], sharedLeakCfg), null);
    assert.equal(mapDiscordMemberProdi(["role_if_b"], sampleCfg), "INFORMATIKA");
    assert.equal(mapDiscordMemberKelas(["role_if_b"], sampleCfg), "B");
    assert.equal(mapDiscordMemberKelas(["role_kls_a"], sampleCfg), "A");
  });

  it("uses universal Kelas role across prodis and honors optional explicit overrides", () => {
    const universalOnlyCfg = resolveEffectiveRolesConfig(
      { kelas: { A: "role_kls_a", B: "role_kls_b" } },
      {} as NodeJS.ProcessEnv,
    );
    assert.equal(resolveMentionRoleFromConfig(universalOnlyCfg, "INFORMATIKA", "A"), "role_kls_a");
    assert.equal(resolveMentionRoleFromConfig(universalOnlyCfg, "SAINS_DATA", "A"), "role_kls_a");
    assert.equal(resolveMentionRoleFromConfig(universalOnlyCfg, "INFORMATIKA_PSDKU_KEBUMEN", "A"), "role_kls_a");

    assert.equal(resolveMentionRoleFromConfig(sampleCfg, "INFORMATIKA", "B"), "role_if_b");
    assert.equal(resolveMentionRoleFromConfig(sampleCfg, "SAINS_DATA", "A"), "role_sd_a");
    assert.equal(resolveMentionRoleFromConfig(sampleCfg, "INFORMATIKA", "A"), "role_kls_a");
    assert.equal(resolveMentionRoleFromConfig(sampleCfg, "INFORMATIKA_PSDKU_KEBUMEN", "A"), "role_kls_a");
    assert.equal(resolveMentionRoleFromConfig(sampleCfg, "INFORMATIKA", "C"), null);
  });
});
