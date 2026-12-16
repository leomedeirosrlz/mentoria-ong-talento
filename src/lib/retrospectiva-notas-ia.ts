// Títulos e resumos das notas internas do mentor (spec 034, US6). Roda só no
// lote, nunca na visita, e só com RETROSPECTIVA_NOTAS_IA=1. É a ÚNICA
// exceção ao contrato do provedor da engine (retrospectiva-engine-fatos.ts),
// e vale só para a edição do mentor, com as notas que ele mesmo escreveu:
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
// O provider carrega por import dinâmico: a leitura viva reusa só os tipos e
// o aplicador e não deve puxar o cliente do modelo.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { MsgChat } from "./ia/provider";
import type { RetroCarga } from "./retrospectiva-carga";
import type { RetroMomento } from "./retrospectiva-momentos";

export const TIMEOUT_NOTAS_MS = 12000;
export const MAX_RESUMOS = 5;
export const MIN_RESUMOS = 2;
export const TITULO_MAX = 40;
export const RESUMO_MAX = 170;
const NOTA_MAX = 600;
const ENCONTROS_MAX = 24;

export type MomentoRegistros = Extract<RetroMomento, { tipo: "registros" }>;

export type NotaEncontroIa = {
  numero: number;
  tema: string | null;
  reflexoes: string | null;
  observacoes: string | null;
  proximoPassoDetalhe: string | null;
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

export async function notasIaLigado(): Promise<boolean> {
  if (process.env.RETROSPECTIVA_NOTAS_IA !== "1") return false;
  const { providerConfigurado } = await import("./ia/provider");
  return providerConfigurado();
}

// ---------- higiene do texto que vai ao modelo ----------

const CONTATO = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // e-mail
  /\bhttps?:\/\/\S+|\bwww\.\S+/gi, // link
  /(?:\+?\d[\d\s().-]{7,}\d)/g, // telefone, CPF, conta
];

function semAcento(texto: string) {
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
};

export function encontrosDoPrompt(notas: NotasDaDupla): EncontroNoPrompt[] {
  const partes = partesDosNomes(notas.nomes);
  return notas.encontros
    .map((e) => {
      const tema = higienizarNota(e.tema, partes);
      const reflexoes = higienizarNota(e.reflexoes, partes);
      const observacoes = higienizarNota(e.observacoes, partes);
      const proximo = higienizarNota(e.proximoPassoDetalhe, partes);
      return {
        numero: e.numero,
        ...(tema ? { tema } : {}),
        ...(reflexoes ? { reflexoes } : {}),
        ...(observacoes ? { observacoes } : {}),
        ...(proximo ? { proximo_passo: proximo } : {}),
      };
    })
    // tema sozinho já tem tela própria (trilha): só vale com nota escrita
    .filter((e) => e.reflexoes || e.observacoes || e.proximo_passo)
    .slice(-ENCONTROS_MAX);
}

export function montarPromptNotas(
  encontros: readonly EncontroNoPrompt[],
  sessao: boolean,
): MsgChat[] {
  const unidade = sessao ? "sessão" : "encontro";
  return [
    {
      role: "system",
      content: [
        `Você ajuda a montar a retrospectiva de uma pessoa voluntária que foi mentora de um jovem. Abaixo estão as anotações internas que ela escreveu depois de cada ${unidade}.`,
        `Escolha de ${MIN_RESUMOS} a ${MAX_RESUMOS} ${sessao ? "sessões" : "encontros"} mais marcantes e escreva, para cada um, um título curto (até ${TITULO_MAX} caracteres) e um resumo de uma ou duas frases (até ${RESUMO_MAX} caracteres).`,
        "Escreva em português do Brasil, falando com a pessoa mentora na segunda pessoa (você), sobre o trabalho da dupla: o que vocês conversaram, o que você percebeu e o que combinaram.",
        "Chame o jovem só de 'a pessoa mentorada'. Não use nomes, marcadores entre colchetes, contatos, datas, números de documento nem detalhes de saúde, família, dinheiro, religião, sexualidade, situação legal ou violência. Se uma nota só fala disso, pule esse encontro.",
        "Não invente nada que não esteja nas notas. Sem travessão, sem aspas, sem emoji.",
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
const SENSIVEL =
  /\b(?:saude|doen[cç]a|doente|diagnost\w*|depress\w*|ansiedade|ansios\w*|terapia|terapeuta|psicolog\w*|psiquiatr\w*|remedio\w*|medicament\w*|gravid\w*|gestante|aborto|luto|falec\w*|morte|morreu|suicid\w*|autolesao|automutila\w*|violencia|abuso|agress\w*|assedio|policia|preso|presa|prisao|processo judicial|droga\w*|alcool\w*|divida\w*|salario|renda familiar|religi\w*|igreja|sexual\w*|orientacao sexual|transi[cç]ao|imigra\w*|deficiencia|laudo)\b/;
const PRIMEIRA_PESSOA = /\b(?:minha|minhas|meu|meus|mim|comigo)\b/i;
const PROIBIDO = /[—–"“”‘’«»`*#_[\]{}<>|@\\]|https?:|www\.|\d{4,}|[\p{Extended_Pictographic}]/u;

function textoValido(texto: unknown, min: number, max: number, partes: readonly string[]) {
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

function jsonDaResposta(bruto: string): unknown {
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
 *  sozinho; com menos de MIN_RESUMOS válidos, a dupla fica sem resumo. */
export function resumosValidos(
  bruto: string | null | undefined,
  notas: NotasDaDupla,
  numerosNoPrompt: readonly number[],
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
  if (itens.length < MIN_RESUMOS) return null;
  itens.sort((a, b) => a.numero - b.numero);
  return {
    tipo: "registros",
    sessao: notas.sessao,
    origem: "resumo-notas",
    encontros: itens.map(({ numero, titulo, resumo }) => ({
      numero,
      trechos: [{ rotulo: titulo, texto: resumo }],
    })),
  };
}

// ---------- chamada ----------

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(timer));
}

async function resumirDupla(notas: NotasDaDupla): Promise<MomentoRegistros | null> {
  const encontros = encontrosDoPrompt(notas);
  if (encontros.length < MIN_RESUMOS) return null;
  try {
    const { chamarModelo } = await import("./ia/provider");
    const resposta = await comPrazo(
      chamarModelo(montarPromptNotas(encontros, notas.sessao), undefined, {
        papeis: [],
        tools: [],
        esforco: "baixo",
        maxTokens: 900,
        timeoutMs: TIMEOUT_NOTAS_MS,
      }),
      TIMEOUT_NOTAS_MS + 500,
    );
    if (!resposta || !resposta.ok || resposta.truncado) return null;
    return resumosValidos(
      resposta.mensagem.content,
      notas,
      encontros.map((e) => e.numero),
    );
  } catch {
    return null;
  }
}

/** Resumos por dupla do mentor (chave duplaId). Null quando a flag está
 *  desligada, a carga não é de mentor ou nenhuma dupla rendeu resumo. */
export async function gerarResumosDasNotas(
  carga: RetroCarga,
  notas: readonly NotasDaDupla[],
): Promise<Record<string, MomentoRegistros> | null> {
  if (carga.papel !== "mentor" || !(await notasIaLigado())) return null;
  const capitulos = new Set(carga.edicao.jornadas.map((b) => b.duplaId));
  const saida: Record<string, MomentoRegistros> = {};
  for (const dupla of notas) {
    if (!capitulos.has(dupla.duplaId)) continue;
    const resumo = await resumirDupla(dupla);
    if (resumo) saida[dupla.duplaId] = resumo;
  }
  return Object.keys(saida).length ? saida : null;
}

// ---------- carga das notas (lote) ----------

/** Lê as notas das duplas em que o leitor é o mentor, sob a sessão efêmera
 *  dele (a RLS já devolve só o que ele escreveu ou pode ler). */
export async function carregarNotasDoMentor(
  cliente: SupabaseClient,
): Promise<NotasDaDupla[]> {
  const { getMeComCliente, getMinhasDuplas } = await import("./queries");
  const [me, duplas] = await Promise.all([
    getMeComCliente(cliente),
    getMinhasDuplas(cliente),
  ]);
  if (!me) return [];
  return duplas
    .filter((dupla) => dupla.mentor?.id === me.id)
    .map((dupla) => ({
      duplaId: dupla.id,
      sessao: dupla.trilha === "especialista",
      nomes: [
        dupla.mentorado?.nome,
        dupla.mentorado?.nome_social,
        dupla.mentor?.nome,
        dupla.mentor?.nome_social,
      ].filter((nome): nome is string => !!nome?.trim()),
      encontros: dupla.encontros
        .filter((e) => e.status === "realizado" && e.registro)
        .sort((a, b) => a.numero - b.numero)
        .map((e) => ({
          numero: e.numero,
          tema: e.registro?.tema ?? null,
          reflexoes: e.registro?.reflexoes ?? null,
          observacoes: e.registro?.observacoes ?? null,
          proximoPassoDetalhe:
            e.registro?.proximo_passo === "outro"
              ? (e.registro?.proximo_passo_detalhe ?? null)
              : null,
        })),
    }));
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
    if (momento.origem !== "resumo-notas" || !Array.isArray(momento.encontros)) continue;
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
      origem: "resumo-notas",
      encontros,
    };
  }
  return Object.keys(saida).length ? saida : null;
}
