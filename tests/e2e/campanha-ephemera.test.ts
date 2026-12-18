// Prova da guarda do bootstrap da campanha-smoke com URLs fabricadas:
// só o efêmero local (localhost na porta 55321 do supabase/config.toml)
// libera desativar a campanha ativa estrangeira; persistente, staging e
// hospedado nunca passam.
import { describe, expect, it } from "vitest";
import { baseEphemeraLocal } from "./campanha-ephemera";

describe("baseEphemeraLocal (guarda da campanha-smoke)", () => {
  it("aceita só o efêmero local canônico", () => {
    expect(baseEphemeraLocal("http://127.0.0.1:55321")).toBe(true);
    expect(baseEphemeraLocal("http://localhost:55321")).toBe(true);
    expect(baseEphemeraLocal("http://[::1]:55321")).toBe(true);
  });

  it("rejeita o persistente local, host sem porta e hospedados", () => {
    // 54321 é o stack realiza.vc persistente — campanha real mora lá.
    expect(baseEphemeraLocal("http://127.0.0.1:54321")).toBe(false);
    expect(baseEphemeraLocal("http://localhost:54321")).toBe(false);
    expect(baseEphemeraLocal("http://127.0.0.1")).toBe(false);
    expect(baseEphemeraLocal("http://127.0.0.1:55322")).toBe(false);
    expect(
      baseEphemeraLocal("https://onkosatlcvircdrfgyzq.supabase.co")
    ).toBe(false);
    expect(baseEphemeraLocal("https://db.example.com:55321")).toBe(false);
  });

  it("rejeita lixo e vazio sem lançar", () => {
    expect(baseEphemeraLocal("")).toBe(false);
    expect(baseEphemeraLocal("não-é-uma-url")).toBe(false);
    expect(baseEphemeraLocal("http://127.0.0.1:55321.evil.com")).toBe(false);
  });
});
