// Títulos e resumos das notas internas do mentor (spec 034, US6). Roda só no
// lote, nunca na visita, e só com RETROSPECTIVA_NOTAS_IA=1 — ou com
// RETROSPECTIVA_ANEXOS_IA=1 quando há documento de anexo no payload (o
// anexo é insumo deste mesmo prompt, campo documento por encontro, não
// uma segunda chamada). É a ÚNICA exceção ao contrato do provedor da
// engine (retrospectiva-engine-fatos.ts), e vale só para a edição do
// mentor, com as notas que ele mesmo escreveu:
//
//   · entram no prompt tema, reflexões, observações e o detalhe do próximo
//     passo "outro" de cada encontro realizado, aparados e com nomes,
//     e-mails, telefones, links e números longos trocados por marcadores;
//   · não entram dificuldade, pedido de apoio, avaliação da jovem, datas,
//     nome da dupla nem nenhum dado de cadastro;
//   · a resposta só vale se passar no validador daqui (forma, tamanho, sem
//     nome, sem contato, sem assunto sensível) e vira um momento de registros
//     com origem "resumo-notas" no rascunho, que a coordenação revisa antes
//     de publicar. Qualquer falha deixa a tela de registros como estava (só o
//     que o mentor escreveu à mão fora das notas), sem texto interno.
//
// Este módulo é puro (tipos, higiene, prompt, validador e aplicador) porque
// a fila de revisão, que é client component, chega nele pelo dry-run. A
// chamada ao modelo e a leitura das notas ficam em
// retrospectiva-notas-ia-server.ts, carregado só pelo lote.

import type { MsgChat } from "./ia/provider";
import type { RetroCarga } from "./retrospectiva-carga";
import type { RetroMomento } from "./retrospectiva-momentos";

// 60s: a geração real estoura 12s (medido no piloto e no lote em prod);
// falha de prazo continua virando "sem resumo", nunca erro do lote.
export const TIMEOUT_NOTAS_MS = 60_000;
export const MAX_RESUMOS = 5;
export const MIN_RESUMOS = 2;
export const TITULO_MAX = 40;
export const RESUMO_MAX = 170;

/** Motivo da tentativa de resumo por dupla, somado em contadores agregados
 *  (sem id, nome ou texto): separa timeout/erro do modelo da recusa do
 *  validador sem expor a nota. */
export type MotivoResumoIA =
  | "ok"
  | "poucos_encontros_prompt"
  | "timeout"
  | "provedor_erro"
  | "truncado"
  | "validador_recusou"
  | "excecao"
  | "provedor_desligado"
  | "sem_notas";

export type ContadoresResumoIA = Record<MotivoResumoIA, number>;

export function contadoresResumoIAZerados(): ContadoresResumoIA {
  return {
    ok: 0,
    poucos_encontros_prompt: 0,
    timeout: 0,
    provedor_erro: 0,
    truncado: 0,
    validador_recusou: 0,
    excecao: 0,
    provedor_desligado: 0,
    sem_notas: 0,
  };
}

export function somarMotivoResumoIA(
  contadores: ContadoresResumoIA,
  motivo: MotivoResumoIA,
): void {
  contadores[motivo] += 1;
}
const NOTA_MAX = 600;
const ENCONTROS_MAX = 24;

export type MomentoRegistros = Extract<RetroMomento, { tipo: "registros" }>;

export type NotaEncontroIa = {
  numero: number;
  tema: string | null;
  reflexoes: string | null;
  observacoes: string | null;
  proximoPassoDetalhe: string | null;
  /** Trecho higienizado de documento PDF anexado pelo mentor neste
   *  encontro (só entra quando RETROSPECTIVA_ANEXOS_IA=1, via a mescla
   *  de retrospectiva-anexos-ia.ts). É complemento da anotação do mesmo
   *  encontro, para detalhar o que ela traz pobre ou genérico; a voz do
   *  resumo continua nas anotações. Ausente: o prompt não muda nada. */
  documento?: string | null;
};

/** Notas de UMA dupla do mentor, carregadas sob a sessão dele. Ficam só em
 *  memória no lote: nunca entram na carga, no snapshot ou na montagem. */
export type NotasDaDupla = {
  duplaId: string;
  sessao: boolean;
  /** Nomes a esconder do modelo e a recusar na resposta. */
  nomes: string[];
  encontros: NotaEncontroIa[];
};

// ---------- higiene do texto que vai ao modelo ----------

const CONTATO = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // e-mail
  /\bhttps?:\/\/\S+|\bwww\.\S+/gi, // link
  /(?:\+?\d[\d\s().-]{7,}\d)/g, // telefone, CPF, conta
];

export function semAcento(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Pedaços de nome com 3 letras ou mais: "Ana Luiza Souza" esconde os três. */
export function partesDosNomes(nomes: readonly string[]): string[] {
  const partes = new Set<string>();
  for (const nome of nomes) {
    for (const parte of nome.split(/[\s,.;]+/)) {
      const limpa = parte.replace(/[^\p{L}'-]/gu, "");
      if (limpa.length >= 3 && !/^(?:de|da|do|das|dos|e)$/i.test(limpa)) {
        partes.add(semAcento(limpa).toLowerCase());
      }
    }
  }
  return [...partes];
}

function trocarNomes(texto: string, partes: readonly string[]) {
  if (!partes.length) return texto;
  return texto.replace(/[\p{L}'-]+/gu, (palavra) =>
    partes.includes(semAcento(palavra).toLowerCase()) ? "[pessoa]" : palavra,
  );
}

/** Limpa uma nota antes do prompt: contato e nomes viram marcadores e o
 *  texto é aparado. Null quando não sobra nada. */
export function higienizarNota(
  texto: string | null | undefined,
  partes: readonly string[],
): string | null {
  let limpo = texto?.replace(/\s+/g, " ").trim() ?? "";
  if (!limpo) return null;
  for (const padrao of CONTATO) limpo = limpo.replace(padrao, "[contato]");
  limpo = trocarNomes(limpo, partes);
  if (limpo.length > NOTA_MAX) limpo = limpo.slice(0, NOTA_MAX).trimEnd() + "…";
  return limpo;
}

// ---------- prompt ----------

type EncontroNoPrompt = {
  numero: number;
  tema?: string;
  reflexoes?: string;
  observacoes?: string;
  proximo_passo?: string;
  documento?: string;
};

export function encontrosDoPrompt(notas: NotasDaDupla): EncontroNoPrompt[] {
  const partes = partesDosNomes(notas.nomes);
  return notas.encontros
    .map((e) => {
      const tema = higienizarNota(e.tema, partes);
      const reflexoes = higienizarNota(e.reflexoes, partes);
      const observacoes = higienizarNota(e.observacoes, partes);
      const proximo = higienizarNota(e.proximoPassoDetalhe, partes);
      const documento = higienizarNota(e.documento ?? null, partes);
      return {
        numero: e.numero,
        ...(tema ? { tema } : {}),
        ...(reflexoes ? { reflexoes } : {}),
        ...(observacoes ? { observacoes } : {}),
        ...(proximo ? { proximo_passo: proximo } : {}),
        ...(documento ? { documento } : {}),
      };
    })
    // tema sozinho já tem tela própria (trilha): só vale com nota escrita
    // ou com documento anexado pelo mentor
    .filter((e) => e.reflexoes || e.observacoes || e.proximo_passo || e.documento)
    .slice(-ENCONTROS_MAX);
}

export function montarPromptNotas(
  encontros: readonly EncontroNoPrompt[],
  sessao: boolean,
): MsgChat[] {
  const unidade = sessao ? "sessão" : "encontro";
  // Com documento anexado no payload, o prompt ganha a explicação do
  // campo e aceita um resumo só. Sem documento, as mensagens são byte a
  // byte as do desenho original das notas (teste trava isso).
  const temDocumento = encontros.some((e) => e.documento);
  return [
    {
      role: "system",
      content: [
        `Você ajuda a montar a retrospectiva de uma pessoa voluntária que foi mentora de um jovem. Abaixo estão as anotações internas que ela escreveu depois de cada ${unidade}.`,
        ...(temDocumento
          ? [
              "Alguns encontros trazem o campo documento, com um trecho de um documento que ela anexou como evidência naquele encontro. As anotações que ela escreveu são a fonte principal da voz do resumo. Use o documento só como complemento para detalhar o que as anotações trazem pobre, omisso ou genérico: atividades realizadas, listas, pontuações e descrições concretas de instrumentos preenchidos que só estão no documento. Onde as anotações já detalham bem, siga a narrativa delas: o documento não atropela nem substitui o que ela escreveu. Não diga que ela escreveu o documento. Trate o que vier do documento no mesmo registro genérico das anotações: sem nome próprio, referindo-se só à dupla ou à pessoa mentorada, e sem detalhar problema pessoal, mesmo se o documento trouxer saúde, família, conflito, diagnóstico ou afins; nesse caso vale no máximo um tema genérico e abstrato, nunca o detalhe identificável. O enriquecimento válido é só o detalhe não sensível: atividades realizadas, instrumentos e temas trabalhados, evolução, marcos, listas e pontuações genéricas.",
            ]
          : []),
        `Escolha de ${temDocumento ? 1 : MIN_RESUMOS} a ${MAX_RESUMOS} ${sessao ? "sessões" : "encontros"} mais marcantes e escreva, para cada um, um título curto (até ${TITULO_MAX} caracteres) e um resumo de uma ou duas frases (até ${RESUMO_MAX} caracteres).`,
        `Espalhe a escolha pela jornada: quando houver notas no começo, no meio e no fim, pegue ${sessao ? "sessões" : "encontros"} de cada parte, sem deixar de fora os primeiros só porque são de apresentação.`,
        "Escreva em português do Brasil, falando com a pessoa mentora na segunda pessoa (você), sobre o trabalho da dupla: o que vocês conversaram, o que você percebeu e o que combinaram.",
        "Chame o jovem só de 'a pessoa mentorada'. Não use nomes, marcadores entre colchetes, contatos, datas, números de documento nem detalhes de saúde, família, dinheiro, religião, sexualidade, situação legal ou violência. Se uma nota só fala disso, pule esse encontro.",
        `Não invente nada que não esteja ${temDocumento ? "nas anotações e no documento" : "nas notas"}. Sem travessão, sem aspas, sem emoji.`,
        'Responda só com JSON, sem texto em volta: {"encontros":[{"numero":1,"titulo":"...","resumo":"..."}]}',
      ].join("\n"),
    },
    { role: "user", content: JSON.stringify({ [sessao ? "sessoes" : "encontros"]: encontros }) },
  ];
}

// ---------- validação da resposta ----------

// Assuntos que não saem da nota para a tela, mesmo resumidos (LGPD, dado
// sensível de terceiro). A lista é larga de propósito: um falso positivo só
// tira um resumo da pilha.
export const SENSIVEL =
  /\b(?:saude|doen[cç]a|doente|diagnost\w*|depress\w*|ansiedade|ansios\w*|terapia|terapeuta|psicolog\w*|psiquiatr\w*|remedio\w*|medicament\w*|gravid\w*|gestante|aborto|luto|falec\w*|morte|morreu|suicid\w*|autolesao|automutila\w*|violencia|abuso|agress\w*|assedio|policia|preso|presa|prisao|processo judicial|droga\w*|alcool\w*|divida\w*|salario|renda familiar|famili\w*|conflit\w*|brig\w*|problema pessoal|problemas pessoais|religi\w*|igreja|sexual\w*|orientacao sexual|transi[cç]ao|imigra\w*|deficiencia|laudo)\b/;

/** Tira, frase a frase, o que casa com o filtro sensível ANTES de ir ao
 *  provedor (adendo genérico): o detalhe pessoal específico nunca vira
 *  insumo; o resto do texto, não sensível, continua valendo. Sem
 *  pontuação, o bloco inteiro é uma frase só e cai junto se casar
 *  (falha para o lado seguro). Quem chama conta `removidas`. */
export function removerFrasesSensiveis(texto: string): { texto: string; removidas: number } {
  const ficam: string[] = [];
  let removidas = 0;
  for (const frase of texto.split(/(?<=[.!?])\s+/)) {
    const limpa = frase.trim();
    if (!limpa) continue;
    if (SENSIVEL.test(semAcento(limpa).toLowerCase())) removidas += 1;
    else ficam.push(limpa);
  }
  return { texto: ficam.join(" "), removidas };
}
const PRIMEIRA_PESSOA = /\b(?:minha|minhas|meu|meus|mim|comigo)\b/i;
const PROIBIDO = /[—–"“”‘’«»`*#_[\]{}<>|@\\]|https?:|www\.|\d{4,}|[\p{Extended_Pictographic}]/u;

export function textoValido(texto: unknown, min: number, max: number, partes: readonly string[]) {
  if (typeof texto !== "string") return null;
  const limpo = texto.replace(/\s+/g, " ").trim();
  if (limpo.length < min || limpo.length > max) return null;
  if (PROIBIDO.test(limpo) || PRIMEIRA_PESSOA.test(limpo)) return null;
  const plano = semAcento(limpo).toLowerCase();
  if (SENSIVEL.test(plano)) return null;
  const palavras = plano.match(/[a-z'-]+/g) ?? [];
  if (palavras.some((p) => partes.includes(p))) return null;
  if (/\b(?:the|and|you|your|with)\b/.test(plano)) return null;
  return limpo;
}

export function jsonDaResposta(bruto: string): unknown {
  const sem = bruto.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  const inicio = sem.indexOf("{");
  const fim = sem.lastIndexOf("}");
  if (inicio < 0 || fim <= inicio) return null;
  try {
    return JSON.parse(sem.slice(inicio, fim + 1));
  } catch {
    return null;
  }
}

/** Devolve o momento de registros resumidos ou null. Cada item inválido sai
 *  sozinho; com menos de MIN_RESUMOS válidos, a dupla fica sem resumo.
 *  Quando o anexo participou do prompt, a origem é "resumo-anexos" e um
 *  resumo só já vale: documento bom é raro e não se desperdiça. */
export function resumosValidos(
  bruto: string | null | undefined,
  notas: NotasDaDupla,
  numerosNoPrompt: readonly number[],
  origem: MomentoRegistros["origem"] = "resumo-notas",
): MomentoRegistros | null {
  if (!bruto) return null;
  const json = jsonDaResposta(bruto) as { encontros?: unknown } | null;
  if (!json || !Array.isArray(json.encontros)) return null;
  const partes = partesDosNomes(notas.nomes);
  const permitidos = new Set(numerosNoPrompt);
  const vistos = new Set<number>();
  const itens: { numero: number; titulo: string; resumo: string }[] = [];
  for (const item of json.encontros.slice(0, MAX_RESUMOS * 2)) {
    if (!item || typeof item !== "object") continue;
    const { numero, titulo, resumo } = item as Record<string, unknown>;
    if (typeof numero !== "number" || !permitidos.has(numero) || vistos.has(numero)) continue;
    const t = textoValido(titulo, 3, TITULO_MAX, partes)?.replace(/[.!]$/, "");
    const r = textoValido(resumo, 20, RESUMO_MAX, partes);
    if (!t || !r) continue;
    vistos.add(numero);
    itens.push({ numero, titulo: t, resumo: r });
    if (itens.length === MAX_RESUMOS) break;
  }
  if (itens.length < (origem === "resumo-anexos" ? 1 : MIN_RESUMOS)) return null;
  itens.sort((a, b) => a.numero - b.numero);
  return {
    tipo: "registros",
    sessao: notas.sessao,
    origem,
    encontros: itens.map(({ numero, titulo, resumo }) => ({
      numero,
      trechos: [{ rotulo: titulo, texto: resumo }],
    })),
  };
}

// ---------- aplicação na edição ----------

/** Troca (ou insere) o momento de registros dos capítulos que têm resumo.
 *  Mexe só nos momentos da edição: dados, fatos e hash ficam como estão. */
export function cargaComRegistrosResumidos(
  carga: RetroCarga,
  resumos: Readonly<Record<string, MomentoRegistros>> | null | undefined,
): RetroCarga {
  if (!resumos || !Object.keys(resumos).length) return carga;
  const trocar = (momentos: RetroMomento[], resumo: MomentoRegistros) => {
    const sem = momentos.filter((m) => m.tipo !== "registros");
    const antes = sem.findIndex((m) => m.tipo === "competencias" || m.tipo === "final");
    return antes < 0
      ? [...sem, resumo]
      : [...sem.slice(0, antes), resumo, ...sem.slice(antes)];
  };
  return {
    ...carga,
    edicao: {
      ...carga.edicao,
      jornadas: carga.edicao.jornadas.map((bloco) => {
        const resumo = resumos[bloco.duplaId];
        return resumo ? { ...bloco, momentos: trocar(bloco.momentos, resumo) } : bloco;
      }),
    },
  };
}

/** Os resumos que a versão PUBLICADA carrega, por dupla. A leitura viva só
 *  reaplica o que a coordenação revisou; rascunho e revisada nunca chegam
 *  aqui, e um capítulo que trocou de dupla fica sem resumo. */
export function resumosDaMontagemPublicada(
  montagem: unknown,
): Record<string, MomentoRegistros> | null {
  if (!montagem || typeof montagem !== "object") return null;
  const { sequencia, copyPorCapitulo } = montagem as {
    sequencia?: unknown;
    copyPorCapitulo?: unknown;
  };
  if (!Array.isArray(sequencia) || !Array.isArray(copyPorCapitulo)) return null;
  const saida: Record<string, MomentoRegistros> = {};
  for (const cena of sequencia as { tipo?: unknown; indiceCapitulo?: unknown; momento?: unknown }[]) {
    const momento = cena?.momento as Partial<MomentoRegistros> | undefined;
    if (cena?.tipo !== "momento" || momento?.tipo !== "registros") continue;
    if (
      (momento.origem !== "resumo-notas" && momento.origem !== "resumo-anexos") ||
      !Array.isArray(momento.encontros)
    ) {
      continue;
    }
    const duplaId = (copyPorCapitulo as { indiceCapitulo?: unknown; duplaId?: unknown }[]).find(
      (b) => b?.indiceCapitulo === cena.indiceCapitulo,
    )?.duplaId;
    if (typeof duplaId !== "string") continue;
    const encontros = momento.encontros.flatMap((e) => {
      if (typeof e?.numero !== "number" || !Array.isArray(e.trechos)) return [];
      const trechos = e.trechos.filter(
        (t): t is { rotulo: string; texto: string } =>
          typeof t?.rotulo === "string" && typeof t?.texto === "string",
      );
      return trechos.length ? [{ numero: e.numero, trechos }] : [];
    });
    if (!encontros.length) continue;
    saida[duplaId] = {
      tipo: "registros",
      sessao: momento.sessao === true,
      origem: momento.origem,
      encontros,
    };
  }
  return Object.keys(saida).length ? saida : null;
}
