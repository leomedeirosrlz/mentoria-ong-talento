import type { Endereco } from "./types";
import { nomeProprio } from "./utils";

export const UFS_BR = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
  "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

const limpo = (v: string | null | undefined) => (v ?? "").trim().replace(/\s+/g, " ");
const ouNull = (v: string) => v || null;
const dentro = (v: string | null, max: number) => v == null || v.length <= max;

function campo(formData: FormData, prefix: string, nome: string): string {
  return limpo(String(formData.get(`${prefix}${nome}`) ?? ""));
}

/** Endereço civil completo nos dois modos aceitos: Brasil histórico ou
 *  exterior sinalizado. A regra fica fora da UI porque documentos, lacunas
 *  de cadastro e RPCs precisam concordar sobre o que significa "completo". */
export function enderecoCivilCompleto(e: Endereco | null | undefined): boolean {
  if (!e) return false;
  if (e.sem_cep_br === true) {
    return (
      !!e.logradouro?.trim() &&
      e.logradouro.trim().length <= 200 &&
      !!e.cidade?.trim() &&
      e.cidade.trim().length <= 120 &&
      !e.uf?.trim() &&
      !e.cep?.trim() &&
      dentro(e.numero?.trim() || null, 20) &&
      dentro(e.complemento?.trim() || null, 100) &&
      dentro(e.bairro?.trim() || null, 120)
    );
  }
  return (
    !!e.logradouro?.trim() &&
    e.logradouro.trim().length <= 200 &&
    !!e.numero?.trim() &&
    e.numero.trim().length <= 20 &&
    !!e.bairro?.trim() &&
    e.bairro.trim().length <= 120 &&
    !!e.cidade?.trim() &&
    e.cidade.trim().length <= 120 &&
    !!e.uf &&
    UFS_BR.includes(e.uf.trim() as (typeof UFS_BR)[number]) &&
    (e.cep ?? "").replace(/\D/g, "").length === 8 &&
    dentro(e.complemento?.trim() || null, 100)
  );
}

/** Parser fechado do formulário de endereço. No exterior preserva a caixa
 *  original de rua/cidade/complemento: códigos postais e endereços como
 *  "250 Bloor St W" perdem sentido quando passam por nome próprio. */
export function parseEnderecoCivilForm(
  formData: FormData,
  opts: { prefix?: string } = {}
): Endereco | { error: string } {
  const prefix = opts.prefix ?? "";
  const semCepBr = ["1", "on", "true"].includes(
    String(formData.get(`${prefix}sem_cep_br`) ?? "").toLowerCase()
  );

  if (semCepBr) {
    const endereco: Endereco = {
      logradouro: ouNull(limpo(campo(formData, prefix, "logradouro"))),
      numero: ouNull(limpo(campo(formData, prefix, "numero"))),
      complemento: ouNull(limpo(campo(formData, prefix, "complemento"))),
      bairro: ouNull(limpo(campo(formData, prefix, "bairro"))),
      cidade: ouNull(limpo(campo(formData, prefix, "cidade"))),
      uf: null,
      cep: null,
      sem_cep_br: true,
    };
    if (!endereco.logradouro || !endereco.cidade) {
      return { error: "Endereço no exterior incompleto: informe endereço e cidade/país." };
    }
    if (!enderecoCivilCompleto(endereco)) {
      return { error: "Endereço no exterior incompleto: informe endereço e cidade/país." };
    }
    return endereco;
  }

  const endereco: Endereco = {
    logradouro: ouNull(nomeProprio(campo(formData, prefix, "logradouro"))),
    numero: ouNull(limpo(campo(formData, prefix, "numero"))),
    complemento: ouNull(limpo(campo(formData, prefix, "complemento"))),
    bairro: ouNull(nomeProprio(campo(formData, prefix, "bairro"))),
    cidade: ouNull(nomeProprio(campo(formData, prefix, "cidade"))),
    uf: ouNull(campo(formData, prefix, "uf").toUpperCase()),
    cep: ouNull(campo(formData, prefix, "cep").replace(/\D/g, "")),
  };

  if (
    !endereco.logradouro ||
    !endereco.numero ||
    !endereco.bairro ||
    !endereco.cidade ||
    !endereco.cep
  ) {
    return { error: "Endereço incompleto: revise logradouro, número, bairro, cidade e UF." };
  }
  if (!endereco.uf || endereco.uf.length !== 2) {
    return { error: "Informe a UF (2 letras)." };
  }
  if (endereco.cep.length !== 8) {
    return { error: "CEP inválido. Use 8 dígitos." };
  }
  if (!enderecoCivilCompleto(endereco)) {
    return { error: "Endereço incompleto: revise logradouro, número, bairro, cidade e UF." };
  }
  return endereco;
}

/** Resumo de uma linha para conferência visual. No exterior não inventa
 *  rótulo de CEP: o código postal estrangeiro pode ir no complemento. */
export function formatarEnderecoResumo(e: Endereco | null | undefined): string | null {
  if (!e) return null;
  const linha = [e.logradouro, e.numero, e.complemento]
    .filter((v) => v?.trim())
    .join(" ");
  if (e.sem_cep_br === true) {
    return [linha, e.bairro, e.cidade].filter(Boolean).join(" - ") || null;
  }
  const cep = (e.cep ?? "").replace(/(\d{5})(\d{3})/, "$1-$2");
  return [linha, e.bairro, e.cidade, e.uf, cep ? `CEP ${cep}` : null]
    .filter(Boolean)
    .join(" - ") || null;
}
