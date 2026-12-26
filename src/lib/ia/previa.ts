// O que a pessoa lê antes de confirmar uma escrita da Liza ou do MCP.

import { z } from "zod";

export const MSG_DATA_HORA =
  "Informe data e hora em ISO 8601 com fuso, ex.: 2026-12-01T19:00:00-03:00.";

const FORMATO_DATA_HORA =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** O Date aceita 30 de fevereiro e anda pro mês seguinte: confere o dia. */
function diaExiste(v: string): boolean {
  const dia = v.slice(0, 10);
  const d = new Date(`${dia}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(dia);
}

/** Todo campo de data e hora de escrita passa por aqui: sem o fuso, o mesmo
 *  texto vira horários diferentes no servidor e no banco. */
export const dataHoraComFuso = (descricao: string) =>
  z
    .string()
    .refine(
      (v) =>
        FORMATO_DATA_HORA.test(v) &&
        diaExiste(v) &&
        !Number.isNaN(Date.parse(v)),
      MSG_DATA_HORA
    )
    .describe(`${descricao} (${MSG_DATA_HORA})`);

/** Texto que sai em nome da pessoa: vai à parte do resumo, sempre inteiro. */
export type TextoPrevia = { rotulo: string; texto: string };

export type Previa = { resumo: string; textos: TextoPrevia[] };

/** O que o `resumo` de uma tool pode devolver. */
export type PreviaBruta =
  | string
  | {
      resumo: string;
      textos?: { rotulo: string; texto: string | null | undefined }[];
    };

/** Teto da coluna ia_confirmacoes.resumo (0163). */
const LIMITE_RESUMO = 2000;

/** A mesma montagem vale pra gravar e pra conferir na confirmação. */
export function montarPrevia(bruta: PreviaBruta): Previa {
  const { resumo, textos = [] } =
    typeof bruta === "string" ? { resumo: bruta } : bruta;
  const cheios = textos.filter((t): t is TextoPrevia => !!t.texto?.trim());
  const letras = [...resumo];
  if (letras.length <= LIMITE_RESUMO) return { resumo, textos: cheios };
  return {
    resumo: `${letras.slice(0, LIMITE_RESUMO - 60).join("")}… (prévia completa abaixo)`,
    textos: [{ rotulo: "Prévia completa", texto: resumo }, ...cheios],
  };
}
