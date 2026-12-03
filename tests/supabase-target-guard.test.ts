import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  inspectResetConfig,
  inspectSeedTarget,
} from "../scripts/lib/supabase-target-guard.mjs";

function configPath(projectId: string | null, api = 55321, db = 55322, analytics = 55327) {
  const dir = mkdtempSync(path.join(tmpdir(), "realiza-guard-"));
  const project = projectId ? `project_id = "${projectId}"\n` : "";
  const file = path.join(dir, "config.toml");
  writeFileSync(file, `${project}\n[api]\nport = ${api}\n\n[db]\nport = ${db}\nshadow_port = 55320\n\n[analytics]\nport = ${analytics}\n`);
  return file;
}

describe("supabase target guard", () => {
  it("aceita o staging remoto aprovado", () => {
    const r = inspectSeedTarget("https://onkosatlcvircdrfgyzq.supabase.co", { env: {} as never });
    expect(r).toMatchObject({ ok: true, kind: "staging" });
  });

  it("recusa host arbitrário com o ref de staging em path ou query", () => {
    for (const rawUrl of [
      "https://evil.example/onkosatlcvircdrfgyzq",
      "https://evil.example/path?ref=onkosatlcvircdrfgyzq",
      "https://onkosatlcvircdrfgyzq.supabase.co.evil.example",
    ]) {
      const r = inspectSeedTarget(rawUrl, { env: {} as never });
      expect(r).toMatchObject({ ok: false, kind: "unknown-remote" });
    }
  });

  it("recusa URL do host de staging fora da base canônica", () => {
    const r = inspectSeedTarget("https://onkosatlcvircdrfgyzq.supabase.co/rest/v1?x=1", { env: {} as never });
    expect(r).toMatchObject({ ok: false, kind: "unknown-remote" });
  });

  it("recusa produção mesmo com override", () => {
    const r = inspectSeedTarget("https://yhjzmxleotahijinjepl.supabase.co", {
      env: { ALLOW_REALIZA_VC_RESET: "1" } as never,
    });
    expect(r).toMatchObject({ ok: false, kind: "production" });
  });

  it("aceita localhost somente na porta do projeto efêmero configurado", () => {
    const file = configPath("realiza-e2e", 55321);
    const r = inspectSeedTarget("http://127.0.0.1:55321", { configPath: file, env: {} as never });
    expect(r).toMatchObject({ ok: true, kind: "local-ephemeral", projectId: "realiza-e2e" });
  });

  it("falha fechado quando a URL local é a porta persistente mas a config é efêmera", () => {
    const file = configPath("realiza-e2e", 55321);
    const r = inspectSeedTarget("http://127.0.0.1:54321", { configPath: file, env: {} as never });
    expect(r).toMatchObject({ ok: false, kind: "port-mismatch" });
  });

  it("recusa config persistente sem override explícito", () => {
    const file = configPath("realiza.vc", 54321);
    const r = inspectSeedTarget("http://127.0.0.1:54321", { configPath: file, env: {} as never });
    expect(r).toMatchObject({ ok: false, kind: "persistent-local" });
  });

  it("aceita o caso excepcional persistente apenas com ALLOW_REALIZA_VC_RESET=1", () => {
    const file = configPath("realiza.vc", 54321);
    const r = inspectSeedTarget("http://127.0.0.1:54321", {
      configPath: file,
      env: { ALLOW_REALIZA_VC_RESET: "1" } as never,
    });
    expect(r).toMatchObject({ ok: true, kind: "persistent-override" });
  });

  it("aceita localhost em runner CI quando a porta bate com a config, mesmo se o project_id ainda for realiza.vc", () => {
    const file = configPath("realiza.vc", 54321);
    const r = inspectSeedTarget("http://127.0.0.1:54321", {
      configPath: file,
      env: { CI: "true" } as never,
    });
    expect(r).toMatchObject({ ok: true, kind: "ci-ephemeral", projectId: "realiza.vc" });
  });

  it("mantém recusa em CI quando a porta local não bate com a config", () => {
    const file = configPath("realiza-e2e", 55321);
    const r = inspectSeedTarget("http://127.0.0.1:54321", {
      configPath: file,
      env: { CI: "true" } as never,
    });
    expect(r).toMatchObject({ ok: false, kind: "port-mismatch" });
  });

  it("recusa host remoto desconhecido em vez de adivinhar", () => {
    const r = inspectSeedTarget("https://abcdefgh.supabase.co", { env: {} as never });
    expect(r).toMatchObject({ ok: false, kind: "unknown-remote" });
  });

  it("recusa config local ambígua", () => {
    const file = configPath(null, 55321);
    const r = inspectSeedTarget("http://localhost:55321", { configPath: file, env: {} as never });
    expect(r).toMatchObject({ ok: false, kind: "ambiguous-config" });
  });

  it("valida config de reset efêmero com portas separadas", () => {
    const file = configPath("realiza-e2e", 55321, 55322);
    const r = inspectResetConfig({ configPath: file, env: {} as never });
    expect(r).toMatchObject({ ok: true, kind: "local-ephemeral", projectId: "realiza-e2e" });
  });

  it("recusa reset do projeto persistente sem override", () => {
    const file = configPath("realiza.vc", 54321, 54322);
    const r = inspectResetConfig({ configPath: file, env: {} as never });
    expect(r).toMatchObject({ ok: false, kind: "persistent-local" });
  });

  it("aceita reset em runner CI com project_id persistente porque o runner é descartável", () => {
    const file = configPath("realiza.vc", 54321, 54322);
    const r = inspectResetConfig({ configPath: file, env: { CI: "true" } as never });
    expect(r).toMatchObject({ ok: true, kind: "ci-ephemeral", projectId: "realiza.vc" });
  });

  it("recusa projeto efêmero colado nas portas persistentes", () => {
    const file = configPath("realiza-e2e", 54321, 55322);
    const r = inspectResetConfig({ configPath: file, env: {} as never });
    expect(r).toMatchObject({ ok: false, kind: "persistent-ports" });
  });

  it("recusa projeto efêmero colado na porta analytics persistente", () => {
    const file = configPath("realiza-e2e", 55321, 55322, 54327);
    const r = inspectResetConfig({ configPath: file, env: {} as never });
    expect(r).toMatchObject({ ok: false, kind: "persistent-ports" });
  });
});
