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

  it("maps Prodi and Kelas from direct and combined prodiKelas roles", () => {
    assert.equal(mapDiscordMemberProdi(["role_sd"], sampleCfg), "SAINS_DATA");
    // Infer Prodi from combined role even if generic Prodi role isn't attached
    assert.equal(mapDiscordMemberProdi(["role_if_b"], sampleCfg), "INFORMATIKA");
    assert.equal(mapDiscordMemberKelas(["role_if_b"], sampleCfg), "B");
    assert.equal(mapDiscordMemberKelas(["role_kls_a"], sampleCfg), "A");
  });

  it("prefers Prodi-specific class role when resolving notifier mention", () => {
    assert.equal(resolveMentionRoleFromConfig(sampleCfg, "INFORMATIKA", "B"), "role_if_b");
    // Falls back to shared Kelas role when no combined Prodi+Kelas role exists
    assert.equal(resolveMentionRoleFromConfig(sampleCfg, "INFORMATIKA", "A"), "role_kls_a");
    assert.equal(resolveMentionRoleFromConfig(sampleCfg, "INFORMATIKA", "C"), null);
  });
});
