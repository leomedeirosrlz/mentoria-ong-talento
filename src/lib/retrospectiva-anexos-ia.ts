// Anexos de registro como INSUMO das notas do mentor na retrospectiva
// (desenho A do plano de 22/dez, E1/T1). O texto do PDF vira o campo
// `documento` por encontro DENTRO do prompt das notas
// (retrospectiva-notas-ia.ts): uma chamada por dupla, um validador só.
// O anexo soma às notas, nunca as substitui — e, quando participou, o
// resumo sai com origem "resumo-anexos" para a tela e a fila tratarem
// sem citar o mentor.
//
// Contrato (LGPD, Fase 1):
//   · só com RETROSPECTIVA_ANEXOS_IA=1 o campo entra (a flag dos anexos
//     sozinha basta para a chamada quando há só documento);
//   · a fonte é só PDF com camada de texto enviado pelo mentor da
//     dupla, extraído LOCALMENTE no lote (lado servidor); imagem/OCR/
//     visão externa nunca entram nesta passada;
//   · o nome do arquivo nunca entra: o tipo abaixo nem tem campo para
//     ele — só numero, mime e texto já extraído em memória;
//   · antes do prompt, o texto passa pela mesma higiene das notas
//     (nomes da dupla, e-mails, telefones, links e números longos viram
//     marcadores) com tetos duros por encontro e por dupla — o teto é
//     POR DUPLA, porque o prompt é montado por dupla — e as frases
//     sensíveis saem antes do envio, contadas (registro genérico:
//     detalhe não sensível enriquece, problema pessoal não detalha);
//   · o texto extraído cru nunca é persistido: vive só em memória no
//     lote e o que chega ao rascunho é só o resumo validado, que a
//     coordenação revisa antes da primeira publicação;
//   · sem anexo, o prompt das notas fica byte a byte igual ao atual
//     (o campo simplesmente não existe no payload);
//   · gate jurídico (docs/lgpd/base-legal.md §6): ligar a flag em
//     produção exige a revisão do termo — é default-off de propósito.
//
// Este módulo é puro (tipos, seleção, higiene, mescla e contadores). A
// extração, o download e a leitura em lote ficam em
// retrospectiva-anexos-ia-server.ts, carregado só pelo lote. O prompt,
// a chamada e o validador são os de retrospectiva-notas-ia(-server).ts.

import {
  higienizarNota,
  partesDosNomes,
  removerFrasesSensiveis,
  type NotaEncontroIa,
  type NotasDaDupla,
} from "./retrospectiva-notas-ia";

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
  /** Não baixado por teto (downloads ou prazo): contado à parte, nunca
   *  como ilegível. */
  excedidoTeto?: boolean;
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
  /** Encontros com documento que entraram no prompt. */
  usados: number;
  imagensPuladas: number;
  pdfsSemTexto: number;
  pdfsIlegiveis: number;
  outrosPulados: number;
  excedidosPorTeto: number;
  /** Frases sensíveis removidas antes do prompt (documento todo
   *  sensível conta todas as suas frases, e nenhuma entra). */
  sensiveisPulados: number;
};

export type EncontroAnexoNoPrompt = {
  numero: number;
  texto: string;
};

export function contadoresAnexosZerados(): ContadoresAnexos {
  return {
    usados: 0,
    imagensPuladas: 0,
    pdfsSemTexto: 0,
    pdfsIlegiveis: 0,
    outrosPulados: 0,
    excedidosPorTeto: 0,
    sensiveisPulados: 0,
  };
}

export function somarContadores(
  destino: ContadoresAnexos,
  origem: ContadoresAnexos,
): ContadoresAnexos {
  destino.usados += origem.usados;
  destino.imagensPuladas += origem.imagensPuladas;
  destino.pdfsSemTexto += origem.pdfsSemTexto;
  destino.pdfsIlegiveis += origem.pdfsIlegiveis;
  destino.outrosPulados += origem.outrosPulados;
  destino.excedidosPorTeto += origem.excedidosPorTeto;
  destino.sensiveisPulados += origem.sensiveisPulados;
  return destino;
}

/** Ordem de prioridade que espalha começo, meio e fim: as pontas
 *  primeiro, depois a bissecção do miolo (meio, quartos, oitavos).
 *  Com teto estourado, o fim do ano não é o primeiro a cair (nem o
 *  começo, nem o meio). */
export function ordemEspalhada(numeros: readonly number[]): number[] {
  const ordenados = [...numeros].sort((a, b) => a - b);
  if (ordenados.length <= 2) return ordenados;
  const saida = [ordenados[0], ordenados[ordenados.length - 1]];
  const fila: [number, number][] = [[1, ordenados.length - 2]];
  while (fila.length) {
    const [ini, fim] = fila.shift()!;
    if (ini > fim) continue;
    const meio = Math.floor((ini + fim) / 2);
    saida.push(ordenados[meio]);
    fila.push([ini, meio - 1], [meio + 1, fim]);
  }
  return saida;
}

const PDF_MIME = "application/pdf";
// Pré-corte do texto cru antes da higiene (que já apara em 600): trava o
// custo das regex sobre um PDF de texto longo.
const CRU_MAX = 4000;

/** Seleciona, higieniza e aparara os anexos de uma dupla para o prompt.
 *  Só PDF com texto entra; imagem, ilegível, sem texto, sensível na
 *  entrada e o que estoura o teto saem com contador — nunca lançam. */
export function anexosDoPrompt(anexos: AnexosDaDupla): {
  encontros: EncontroAnexoNoPrompt[];
  contadores: ContadoresAnexos;
} {
  const contadores = contadoresAnexosZerados();
  const partes = partesDosNomes(anexos.nomes);
  const porNumero = new Map<number, string[]>();
  for (const anexo of anexos.anexos) {
    const mime = anexo.mime?.toLowerCase() ?? "";
    if (anexo.excedidoTeto) {
      contadores.excedidosPorTeto += 1;
      continue;
    }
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
    // E1/T7 + adendo genérico: o filtro de assunto sensível olha a
    // ENTRADA também, frase a frase. A frase sensível (saúde, família,
    // conflito, diagnóstico e afins) sai antes do provedor e conta em
    // sensiveisPulados; o resto do documento, detalhe não sensível,
    // continua valendo como enriquecimento. Se nada sobra, o anexo não
    // entra. Reduz o risco, não zera (a saída continua validada pelo
    // mesmo filtro).
    const { texto: semSensivel, removidas } = removerFrasesSensiveis(limpo);
    if (removidas) contadores.sensiveisPulados += removidas;
    if (!semSensivel) continue;
    porNumero.set(anexo.numero, [...(porNumero.get(anexo.numero) ?? []), semSensivel]);
  }

  // Vários PDFs no mesmo encontro viram um texto só, re-aparado no teto
  // por encontro da higiene (higienizarNota corta em 600).
  const juntados = new Map<number, string>();
  for (const [numero, textos] of porNumero) {
    const juntado = higienizarNota(textos.join(" "), partes);
    if (juntado) juntados.set(numero, juntado);
  }
  // E1/T5: o teto de caracteres corta em ordem espalhada (começo, meio
  // e fim por rodada), nunca do fim para trás em ordem crescente.
  const encontros: EncontroAnexoNoPrompt[] = [];
  let total = 0;
  for (const numero of ordemEspalhada([...juntados.keys()])) {
    const juntado = juntados.get(numero)!;
    if (total + juntado.length > ANEXOS_PROMPT_MAX_CHARS) {
      contadores.excedidosPorTeto += 1;
      continue;
    }
    total += juntado.length;
    encontros.push({ numero, texto: juntado });
  }
  encontros.sort((a, b) => a.numero - b.numero);
  contadores.usados = encontros.length;
  return { encontros, contadores };
}

/** Mescla o documento higienizado de cada anexo no encontro de mesmo
 *  número das notas. Dupla só com anexo vira NotasDaDupla de encontros
 *  só-documento; encontro só com documento entra no prompt como
 *  qualquer outro. Devolve as notas mescladas e a soma dos contadores
 *  de seleção (o ensaio sem provedor lê daqui, sem id/nome/texto). */
export function mesclarNotasComAnexos(
  notas: readonly NotasDaDupla[],
  anexos: readonly AnexosDaDupla[],
): { notas: NotasDaDupla[]; contadores: ContadoresAnexos } {
  const contadores = contadoresAnexosZerados();
  const porDupla = new Map<string, NotasDaDupla>();
  for (const dupla of notas) {
    porDupla.set(dupla.duplaId, {
      ...dupla,
      encontros: dupla.encontros.map((e) => ({ ...e })),
    });
  }
  for (const duplaAnexos of anexos) {
    const { encontros, contadores: daDupla } = anexosDoPrompt(duplaAnexos);
    somarContadores(contadores, daDupla);
    if (!encontros.length) continue;
    const textoPorNumero = new Map(encontros.map((e) => [e.numero, e.texto]));
    const existente = porDupla.get(duplaAnexos.duplaId);
    if (!existente) {
      porDupla.set(duplaAnexos.duplaId, {
        duplaId: duplaAnexos.duplaId,
        sessao: duplaAnexos.sessao,
        nomes: duplaAnexos.nomes,
        encontros: encontros.map(
          (e): NotaEncontroIa => ({
            numero: e.numero,
            tema: null,
            reflexoes: null,
            observacoes: null,
            proximoPassoDetalhe: null,
            documento: e.texto,
          }),
        ),
      });
      continue;
    }
    const comDocumento = existente.encontros.map((e) =>
      textoPorNumero.has(e.numero)
        ? { ...e, documento: textoPorNumero.get(e.numero) }
        : e,
    );
    const numerosNotas = new Set(existente.encontros.map((e) => e.numero));
    for (const numero of [...textoPorNumero.keys()].sort((a, b) => a - b)) {
      if (numerosNotas.has(numero)) continue;
      comDocumento.push({
        numero,
        tema: null,
        reflexoes: null,
        observacoes: null,
        proximoPassoDetalhe: null,
        documento: textoPorNumero.get(numero),
      });
    }
    existente.encontros = comDocumento.sort((a, b) => a.numero - b.numero);
  }
  return { notas: [...porDupla.values()], contadores };
}
