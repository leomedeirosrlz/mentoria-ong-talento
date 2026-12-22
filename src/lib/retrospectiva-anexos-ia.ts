// Anexos de registro como insumo da narrativa "como foi o ano" da
// retrospectiva (Fase 1). Espelha o desenho seguro de
// retrospectiva-notas-ia.ts, com o contrato LGPD apertado:
//
//   · só com RETROSPECTIVA_ANEXOS_IA=1 (default desligado, nada muda sem
//     ela) e só na edição do MENTOR — a edição do jovem nunca recebe
//     campo de anexo, nem bruto nem derivado;
//   · a fonte é só PDF com camada de texto enviado pelo mentor da dupla,
//     extraído LOCALMENTE no lote (lado servidor); imagem/OCR/visão
//     externa nunca entram nesta passada;
//   · o nome do arquivo nunca entra: o tipo abaixo nem tem campo para
//     ele — só numero, mime e texto já extraído em memória;
//   · antes do prompt, o texto passa pela mesma higiene das notas
//     (nomes da dupla, e-mails, telefones, links e números longos viram
//     marcadores) com tetos duros por encontro e por pessoa;
//   · o texto extraído cru nunca é persistido: vive só em memória no
//     lote e o que chega ao rascunho é só o resumo validado (tela de
//     registros, origem "resumo-anexos"), que a coordenação revisa
//     antes da primeira publicação;
//   · gate jurídico (docs/lgpd/base-legal.md §6): ligar a flag em
//     produção exige a revisão do termo — é default-off de propósito.
//
// Este módulo é puro (tipos, seleção, higiene, prompt e validador). A
// extração, o download e a chamada ao modelo ficam em
// retrospectiva-anexos-ia-server.ts, carregado só pelo lote.

import type { MsgChat } from "./ia/provider";
import {
  MAX_RESUMOS,
  RESUMO_MAX,
  TITULO_MAX,
  higienizarNota,
  jsonDaResposta,
  partesDosNomes,
  textoValido,
  type MomentoRegistros,
} from "./retrospectiva-notas-ia";

export const TIMEOUT_ANEXOS_MS = 12000;
/** Teto do texto higienizado que vai ao modelo, por pessoa (todas as
 *  duplas somadas no prompt de uma dupla): o primeiro corte é por
 *  encontro (higienizarNota, 600), este corta a pilha inteira. */
export const ANEXOS_PROMPT_MAX_CHARS = 6000;
/** Download por dupla no lote — teto duro de custo/tempo, o resto nem é
 *  baixado (a contagem fina de skips vive em ContadoresAnexos). */
export const ANEXOS_DOWNLOAD_MAX = 30;

export type AnexoParaPrompt = {
  numero: number;
  mime: string | null;
  /** Texto extraído localmente, ainda cru, só em memória no lote. */
  texto: string | null;
  /** Extração/download falhou (corrompido, >8 MB, sem acesso). */
  ilegivel?: boolean;
};

/** Anexos de UMA dupla do mentor, carregados sob a sessão dele. Nomes a
 *  esconder do modelo e a recusar na resposta, como nas notas. */
export type AnexosDaDupla = {
  duplaId: string;
  sessao: boolean;
  nomes: string[];
  anexos: AnexoParaPrompt[];
};

export type ContadoresAnexos = {
  /** Encontros que entraram no prompt. */
  usados: number;
  imagensPuladas: number;
  pdfsSemTexto: number;
  pdfsIlegiveis: number;
  outrosPulados: number;
  excedidosPorTeto: number;
};

export type EncontroAnexoNoPrompt = {
  numero: number;
  texto: string;
};

const PDF_MIME = "application/pdf";
// Pré-corte do texto cru antes da higiene (que já apara em 600): trava o
// custo das regex sobre um PDF de texto longo.
const CRU_MAX = 4000;

/** Seleciona, higieniza e aparara os anexos de uma dupla para o prompt.
 *  Só PDF com texto entra; imagem, ilegível, sem texto e o que estoura
 *  o teto por pessoa saem com contador — nunca lançam. */
export function anexosDoPrompt(anexos: AnexosDaDupla): {
  encontros: EncontroAnexoNoPrompt[];
  contadores: ContadoresAnexos;
} {
  const contadores: ContadoresAnexos = {
    usados: 0,
    imagensPuladas: 0,
    pdfsSemTexto: 0,
    pdfsIlegiveis: 0,
    outrosPulados: 0,
    excedidosPorTeto: 0,
  };
  const partes = partesDosNomes(anexos.nomes);
  const porNumero = new Map<number, string[]>();
  for (const anexo of anexos.anexos) {
    const mime = anexo.mime?.toLowerCase() ?? "";
    if (mime.startsWith("image/")) {
      contadores.imagensPuladas += 1;
      continue;
    }
    if (mime !== PDF_MIME) {
      contadores.outrosPulados += 1;
      continue;
    }
    if (anexo.ilegivel) {
      contadores.pdfsIlegiveis += 1;
      continue;
    }
    const cru = anexo.texto?.trim() ?? "";
    if (!cru) {
      contadores.pdfsSemTexto += 1;
      continue;
    }
    const limpo = higienizarNota(cru.slice(0, CRU_MAX), partes);
    if (!limpo) {
      contadores.pdfsSemTexto += 1;
      continue;
    }
    porNumero.set(anexo.numero, [...(porNumero.get(anexo.numero) ?? []), limpo]);
  }

  const encontros: EncontroAnexoNoPrompt[] = [];
  let total = 0;
  for (const numero of [...porNumero.keys()].sort((a, b) => a - b)) {
    // Vários PDFs no mesmo encontro viram um texto só, re-aparado no teto
    // por encontro da higiene (higienizarNota corta em 600).
    const juntado = higienizarNota(
      (porNumero.get(numero) ?? []).join(" "),
      partes,
    );
    if (!juntado) continue;
    if (total + juntado.length > ANEXOS_PROMPT_MAX_CHARS) {
      contadores.excedidosPorTeto += 1;
      continue;
    }
    total += juntado.length;
    encontros.push({ numero, texto: juntado });
  }
  contadores.usados = encontros.length;
  return { encontros, contadores };
}

// ---------- prompt ----------

export function montarPromptAnexos(
  encontros: readonly EncontroAnexoNoPrompt[],
  sessao: boolean,
): MsgChat[] {
  const unidade = sessao ? "sessão" : "encontro";
  return [
    {
      role: "system",
      content: [
        `Você ajuda a montar a retrospectiva de uma pessoa voluntária que foi mentora de um jovem. Abaixo estão trechos de documentos que ela anexou como evidência nos registros de cada ${unidade} ao longo do ano.`,
        `Escolha de 1 a ${MAX_RESUMOS} ${unidade}s mais marcantes e escreva, para cada um, um título curto (até ${TITULO_MAX} caracteres) e um resumo de uma ou duas frases (até ${RESUMO_MAX} caracteres) que conte como foi o ano da dupla naquele momento: o que vocês fizeram, conversaram ou produziram juntos.`,
        "Escreva em português do Brasil, falando com a pessoa mentora na segunda pessoa (você), sobre o trabalho da dupla.",
        "Chame o jovem só de 'a pessoa mentorada'. Não use nomes, marcadores entre colchetes, contatos, datas, números de documento nem detalhes de saúde, família, dinheiro, religião, sexualidade, situação legal ou violência. Se um documento só fala disso, pule esse encontro.",
        "Não invente nada que não esteja nos trechos. Sem travessão, sem aspas, sem emoji.",
        'Responda só com JSON, sem texto em volta: {"encontros":[{"numero":1,"titulo":"...","resumo":"..."}]}',
      ].join("\n"),
    },
    {
      role: "user",
      content: JSON.stringify({
        [sessao ? "sessoes" : "encontros"]: encontros,
      }),
    },
  ];
}

// ---------- validação da resposta ----------

/** Momento de registros resumido a partir dos anexos, ou null. Reusa o
 *  validador anti-PII das notas (forma, tamanho, sem nome, sem contato,
 *  sem assunto sensível); cada item inválido sai sozinho e um resumo só
 *  já vale — anexo bom é raro e não se desperdiça por exigir par. */
export function resumosAnexosValidos(
  bruto: string | null | undefined,
  nomes: readonly string[],
  numerosNoPrompt: readonly number[],
  sessao: boolean,
): MomentoRegistros | null {
  if (!bruto) return null;
  const json = jsonDaResposta(bruto) as { encontros?: unknown } | null;
  if (!json || !Array.isArray(json.encontros)) return null;
  const partes = partesDosNomes(nomes);
  const permitidos = new Set(numerosNoPrompt);
  const vistos = new Set<number>();
  const itens: { numero: number; titulo: string; resumo: string }[] = [];
  for (const item of json.encontros.slice(0, MAX_RESUMOS * 2)) {
    if (!item || typeof item !== "object") continue;
    const { numero, titulo, resumo } = item as Record<string, unknown>;
    if (typeof numero !== "number" || !permitidos.has(numero) || vistos.has(numero)) {
      continue;
    }
    const t = textoValido(titulo, 3, TITULO_MAX, partes)?.replace(/[.!]$/, "");
    const r = textoValido(resumo, 20, RESUMO_MAX, partes);
    if (!t || !r) continue;
    vistos.add(numero);
    itens.push({ numero, titulo: t, resumo: r });
    if (itens.length === MAX_RESUMOS) break;
  }
  if (!itens.length) return null;
  itens.sort((a, b) => a.numero - b.numero);
  return {
    tipo: "registros",
    sessao,
    origem: "resumo-anexos",
    encontros: itens.map(({ numero, titulo, resumo }) => ({
      numero,
      trechos: [{ rotulo: titulo, texto: resumo }],
    })),
  };
}
