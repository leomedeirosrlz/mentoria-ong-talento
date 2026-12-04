import { describe, expect, it } from "vitest";
import {
  enderecoCivilCompleto,
  formatarEnderecoResumo,
  parseEnderecoCivilForm,
} from "@/lib/endereco-civil";
import { enderecoLinha, faltantesCivis } from "@/lib/documentos/texto";
import type { DadosCivis, Endereco } from "@/lib/types";

const BR: Endereco = {
  logradouro: "Rua Vergueiro",
  numero: "1200",
  complemento: null,
  bairro: "Liberdade",
  cidade: "São Paulo",
  uf: "SP",
  cep: "01504001",
};

const EXTERIOR: Endereco = {
  logradouro: "250 Bloor St W",
  numero: null,
  complemento: "Apt 402, M8X 0B2",
  bairro: null,
  cidade: "Toronto, Canadá",
  uf: null,
  cep: null,
  sem_cep_br: true,
};

function form(campos: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}

describe("enderecoCivilCompleto", () => {
  it("aceita endereço brasileiro completo no formato legado", () => {
    expect(enderecoCivilCompleto(BR)).toBe(true);
  });

  it("rejeita brasileiro sem número, bairro, UF válida ou CEP de 8 dígitos", () => {
    expect(enderecoCivilCompleto({ ...BR, numero: "" })).toBe(false);
    expect(enderecoCivilCompleto({ ...BR, bairro: null })).toBe(false);
    expect(enderecoCivilCompleto({ ...BR, uf: "sp" })).toBe(false);
    expect(enderecoCivilCompleto({ ...BR, cep: "123" })).toBe(false);
  });

  it("aceita exterior com endereço e cidade/país, sem CEP nem UF", () => {
    expect(enderecoCivilCompleto(EXTERIOR)).toBe(true);
  });

  it("rejeita exterior incompleto ou misturado com CEP/UF brasileiros", () => {
    expect(enderecoCivilCompleto({ ...EXTERIOR, logradouro: "" })).toBe(false);
    expect(enderecoCivilCompleto({ ...EXTERIOR, cidade: null })).toBe(false);
    expect(enderecoCivilCompleto({ ...EXTERIOR, cep: "01504001" })).toBe(false);
    expect(enderecoCivilCompleto({ ...EXTERIOR, uf: "SP" })).toBe(false);
  });
});

describe("parseEnderecoCivilForm", () => {
  it("normaliza brasileiro sem perder o shape legado", () => {
    const out = parseEnderecoCivilForm(form({
      logradouro: " rua   vergueiro ",
      numero: " 1200 ",
      complemento: " casa 2 ",
      bairro: " liberdade ",
      cidade: " são paulo ",
      uf: "sp",
      cep: "01504-001",
    }));
    expect(out).toEqual({
      logradouro: "Rua Vergueiro",
      numero: "1200",
      complemento: "casa 2",
      bairro: "Liberdade",
      cidade: "São Paulo",
      uf: "SP",
      cep: "01504001",
    });
  });

  it("retorna erros claros para endereço parcial, UF e CEP inválido", () => {
    expect(parseEnderecoCivilForm(form({ logradouro: "Rua A" }))).toEqual({
      error: "Endereço incompleto: revise logradouro, número, bairro, cidade e UF.",
    });
    expect(parseEnderecoCivilForm(form({
      logradouro: "Rua A", numero: "1", bairro: "Centro", cidade: "São Paulo", uf: "S", cep: "01504001",
    }))).toEqual({ error: "Informe a UF (2 letras)." });
    expect(parseEnderecoCivilForm(form({
      logradouro: "Rua A", numero: "1", bairro: "Centro", cidade: "São Paulo", uf: "SP", cep: "123",
    }))).toEqual({ error: "CEP inválido. Use 8 dígitos." });
  });

  it("modo exterior preserva caixa original e descarta CEP/UF", () => {
    const out = parseEnderecoCivilForm(form({
      sem_cep_br: "1",
      logradouro: "250 Bloor St W",
      complemento: "Apt 402, M8X 0B2",
      cidade: "Toronto, Canadá",
      uf: "SP",
      cep: "01504-001",
    }));
    expect(out).toEqual(EXTERIOR);
  });

  it("modo exterior exige endereço e cidade/país", () => {
    expect(parseEnderecoCivilForm(form({ sem_cep_br: "on", cidade: "Madrid, Espanha" }))).toEqual({
      error: "Endereço no exterior incompleto: informe endereço e cidade/país.",
    });
  });

  it("prefixo isola o bloco como nos formulários civis existentes", () => {
    const out = parseEnderecoCivilForm(form({
      resp_sem_cep_br: "true",
      resp_logradouro: "Gran Vía 10",
      resp_cidade: "Madrid, Espanha",
    }), { prefix: "resp_" });
    expect(out).toMatchObject({ logradouro: "Gran Vía 10", cidade: "Madrid, Espanha", sem_cep_br: true });
  });
});

describe("compatibilidade com documentos", () => {
  const civis: DadosCivis = {
    nome_civil: "Evelyn Garcia de Paula",
    rg: "12.345.678-9",
    cpf: "123.456.789-09",
    data_nascimento: "1988-03-15",
    endereco: EXTERIOR,
  };

  it("faltantesCivis não cobra endereço brasileiro de quem está no exterior", () => {
    expect(faltantesCivis(civis)).toEqual([]);
  });

  it("enderecoLinha e resumo não inventam CEP no exterior", () => {
    expect(enderecoLinha(EXTERIOR)).not.toContain("CEP");
    expect(formatarEnderecoResumo(EXTERIOR)).toBe("250 Bloor St W Apt 402, M8X 0B2 - Toronto, Canadá");
  });

  it("resumo brasileiro mantém CEP formatado do formato legado", () => {
    expect(formatarEnderecoResumo(BR)).toBe("Rua Vergueiro 1200 - Liberdade - São Paulo - SP - CEP 01504-001");
  });
});
