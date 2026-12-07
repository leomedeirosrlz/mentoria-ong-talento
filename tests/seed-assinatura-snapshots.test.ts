import { describe, expect, it } from "vitest";
import {
  snapshotAutorizacaoDemo,
  snapshotTermoDemo,
} from "../scripts/lib/demo-assinatura-snapshots.mjs";
import { renderDocumentoAssinado } from "@/lib/documentos/pdf";
import type { AssinaturaVia } from "@/lib/types";

const via = (
  slug: "termo-voluntario" | "termo-mentorando" | "autorizacao-responsavel",
  dados_snapshot: AssinaturaVia["dados_snapshot"]
): AssinaturaVia => ({
  id: "assinatura-demo",
  status: "assinado",
  dados_snapshot,
  assinatura_texto:
    slug === "autorizacao-responsavel" ? "Responsável Demo" : "Pessoa Demo",
  assinado_em: "2026-09-04T19:30:00-03:00",
  ip: "177.32.100.42",
  user_agent: "seed-demo-test",
  hash_documento: "0".repeat(64),
  template: {
    slug,
    titulo: "Documento demo",
    versao: 1,
    signatario: slug === "termo-voluntario" ? "profile" : "mentorado",
  },
});

const inicioPdf = (pdf: Uint8Array) => new TextDecoder().decode(pdf.slice(0, 4));

const cpfComDigitosValidos = (cpf: string) => {
  const nums = cpf.split("").map(Number);
  const dv = (base: number[], pesoInicial: number) => {
    const soma = base.reduce((acc, n, i) => acc + n * (pesoInicial - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return dv(nums.slice(0, 9), 10) === nums[9] && dv(nums.slice(0, 10), 11) === nums[10];
};

describe("snapshots de assinatura do seed demo", () => {
  it("gera DadosCivis completo, plausível e determinístico", () => {
    const a = snapshotTermoDemo("Ana Beatriz Souza", "2007-03-14");
    expect(a).toEqual(snapshotTermoDemo("Ana Beatriz Souza", "2007-03-14"));
    expect(a).toMatchObject({
      nome_civil: "Ana Beatriz Souza",
      data_nascimento: "2007-03-14",
    });
    expect(a.cpf).toMatch(/^\d{11}$/);
    expect(cpfComDigitosValidos(a.cpf!)).toBe(true);
    expect(a.rg).toMatch(/^\d{2}\.\d{3}\.\d{3}-\d$/);
    expect(a.endereco).toMatchObject({
      logradouro: expect.any(String),
      numero: expect.any(String),
      bairro: expect.any(String),
      cidade: "São Paulo",
      uf: "SP",
      cep: expect.stringMatching(/^\d{8}$/),
    });
  });

  it.each(["termo-voluntario", "termo-mentorando"] as const)(
    "snapshot de %s renderiza a via assinada",
    async (slug) => {
      const pdf = await renderDocumentoAssinado(
        via(slug, snapshotTermoDemo("Pessoa Demo")),
        null
      );
      expect(inicioPdf(pdf)).toBe("%PDF");
      expect(pdf.length).toBeGreaterThan(1000);
    }
  );

  it("o shape legado do seed não é aceito pelo renderer do termo", async () => {
    await expect(
      renderDocumentoAssinado(
        via("termo-mentorando", {
          nome: "Pessoa Demo",
          documento: "123.456.789-00",
        } as unknown as AssinaturaVia["dados_snapshot"]),
        null
      )
    ).rejects.toThrow("snapshot não corresponde ao termo");
  });

  it("snapshot da autorização traz mentorado, responsável e parentesco renderizáveis", async () => {
    const snapshot = snapshotAutorizacaoDemo("Davi Santos", "Sandra Santos", "Mãe");
    expect(snapshot.mentorado_nome).toBe("Davi Santos");
    expect(snapshot.responsavel).toMatchObject({
      nome_civil: "Sandra Santos",
      parentesco: "Mãe",
    });

    const pdf = await renderDocumentoAssinado(
      via("autorizacao-responsavel", snapshot),
      null
    );
    expect(inicioPdf(pdf)).toBe("%PDF");
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
