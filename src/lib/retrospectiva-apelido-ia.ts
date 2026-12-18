// Apelido da dupla sugerido por modelo (spec 034, US4). Roda só no lote,
// nunca na visita. O modelo vê apenas o id da persona de regra e o id e a
// contagem de cada assunto: nenhum nome, data, tema livre ou texto de
// registro entra no prompt (LGPD). A resposta vira o envelope que
// `processarCopyRetrospectiva` já valida; qualquer falha deixa o apelido
// de regra.

import type { MsgChat } from "./ia/provider";
import type { RetroCarga } from "./retrospectiva-carga";
import { aplicarDestaquesNaEdicao } from "./retrospectiva-destaques";
import {
  APELIDO_MAX_CARACTERES as MAX_CARACTERES,
  APELIDO_MAX_PALAVRAS as MAX_PALAVRAS,
} from "./retrospectiva-engine-copy";

export const TIMEOUT_APELIDO_MS = 2500;

// O provider carrega por import dinâmico: a leitura viva reusa só o
// validador daqui e não deve puxar o cliente do modelo.
export async function apelidoIaLigado(): Promise<boolean> {
  if (process.env.RETROSPECTIVA_APELIDO_IA !== "1") return false;
  const { providerConfigurado } = await import("./ia/provider");
  return providerConfigurado();
}

export type EntradaApelido = {
  personaId: string;
  assuntos: readonly { id: string; encontros: number }[];
};

export function montarPromptApelido(entrada: EntradaApelido): MsgChat[] {
  const dados = {
    persona_de_regra: entrada.personaId,
    assuntos: entrada.assuntos.map(({ id, encontros }) => ({ id, encontros })),
  };
  return [
    {
      role: "system",
      content:
        "Crie um apelido curto e acolhedor, em português do Brasil, para a dupla de mentoria, a partir dos assuntos que mais voltaram nas conversas. Use de 1 a 3 palavras e no máximo 24 caracteres, sem números, sem aspas, sem travessão e sem nomes de pessoas. Responda só com o apelido.",
    },
    { role: "user", content: JSON.stringify(dados) },
  ];
}

/** Devolve o apelido limpo ou null. Só a forma importa aqui: a ancoragem no
 *  fato e as demais regras de copy ficam com a engine. */
export function apelidoValido(bruto: string | null | undefined): string | null {
  const texto = bruto?.trim().replace(/\.$/, "").trim();
  if (!texto || texto.length > MAX_CARACTERES) return null;
  if (/\d|["'“”‘’«»`*#_[\]{}<>:;/\\|@]|[—–]|[\p{Extended_Pictographic}️]|\r|\n/u.test(texto)) {
    return null;
  }
  const palavras = texto.split(/\s+/);
  if (palavras.length > MAX_PALAVRAS) return null;
  if (!palavras.every((p) => /^[\p{L}]+(?:-[\p{L}]+)*$/u.test(p))) return null;
  // Só a primeira palavra pode começar em maiúscula; as demais capitalizadas
  // soam como nome próprio de pessoa.
  if (palavras.slice(1).some((p) => /^\p{Lu}/u.test(p))) return null;
  if (palavras.some((p) => p.length > 1 && p === p.toUpperCase())) return null;
  const limpo = texto.toLowerCase();
  if (/\b(?:the|and|you|your|with)\b/.test(limpo)) return null;
  return texto;
}

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(timer));
}

async function sugerirApelido(entrada: EntradaApelido): Promise<string | null> {
  try {
    const { chamarModelo } = await import("./ia/provider");
    const resposta = await comPrazo(
      chamarModelo(
        montarPromptApelido(entrada),
        `retro-apelido:${entrada.personaId}`,
        {
          papeis: [],
          tools: [],
          esforco: "baixo",
          maxTokens: 24,
          timeoutMs: TIMEOUT_APELIDO_MS,
        },
      ),
      TIMEOUT_APELIDO_MS + 200,
    );
    if (!resposta || !resposta.ok || resposta.truncado) return null;
    return apelidoValido(resposta.mensagem.content);
  } catch {
    return null;
  }
}

export function envelopeDoApelido(personaId: string, apelido: string): string {
  return JSON.stringify({
    cenas: [
      {
        cena_id: "perfil",
        texto: apelido,
        fato_origem: `persona:${personaId}`,
        confianca: "media",
      },
    ],
  });
}

/** Um envelope raw por capítulo da edição, na mesma ordem de
 *  `edicao.jornadas` ("" onde não há persona ou o modelo falhou). Null
 *  quando a flag está desligada ou nenhum capítulo rendeu apelido. */
export async function gerarRawApelidosDaCarga(
  carga: RetroCarga,
): Promise<string[] | null> {
  if (!(await apelidoIaLigado())) return null;
  const edicao = aplicarDestaquesNaEdicao(carga.edicao, carga.jornadas);
  const raws = await Promise.all(
    edicao.jornadas.map(async (bloco) => {
      const persona = bloco.momentos.find((m) => m.tipo === "persona");
      if (persona?.tipo !== "persona") return "";
      const assuntos = bloco.momentos.find((m) => m.tipo === "assuntos");
      const apelido = await sugerirApelido({
        personaId: persona.id,
        assuntos:
          assuntos?.tipo === "assuntos"
            ? assuntos.lista.map(({ id, encontros }) => ({ id, encontros }))
            : [],
      });
      return apelido ? envelopeDoApelido(persona.id, apelido) : "";
    }),
  );
  return raws.some(Boolean) ? raws : null;
}
