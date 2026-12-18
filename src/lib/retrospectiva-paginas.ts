import type { TelaAgregada } from "./retrospectiva-agregada-telas";

// As páginas existem só no player. A versão salva e a leitura linear conservam
// os textos inteiros. Cada página ganha a sua duração, gesto e barra de progresso.
export function dividirTexto(texto: string, limite: number): string[] {
  const partes: string[] = [];
  let resto = texto.trim();
  while (resto.length > limite) {
    const trecho = resto.slice(0, limite + 1);
    const frase =
      Math.max(
        trecho.lastIndexOf(". "),
        trecho.lastIndexOf("? "),
        trecho.lastIndexOf("! "),
      ) + 1;
    let corte = frase > limite * 0.55 ? frase : trecho.lastIndexOf(" ");
    if (corte < 1) corte = limite;
    if (/[\uD800-\uDBFF]/.test(resto[corte - 1])) corte--;
    partes.push(resto.slice(0, corte).trimEnd());
    resto = resto.slice(corte).trimStart();
  }
  if (resto) partes.push(resto);
  return partes;
}

function distribuir<T>(
  itens: T[],
  custo: (item: T) => number,
  limite: number,
  max: number,
) {
  const paginas: T[][] = [];
  let gasto = 0;
  for (const item of itens) {
    const peso = custo(item);
    const pagina = paginas.at(-1);
    if (!pagina || pagina.length >= max || gasto + peso > limite) {
      paginas.push([item]);
      gasto = peso;
    } else {
      pagina.push(item);
      gasto += peso;
    }
  }
  // Evita terminar uma lista numa página com uma única linha solta.
  const penultima = paginas.at(-2);
  if (
    penultima &&
    penultima.length > 2 &&
    paginas.at(-1)?.length === 1 &&
    gasto + custo(penultima.at(-1)!) <= limite
  )
    paginas.at(-1)!.unshift(penultima.pop()!);
  return paginas;
}

/** Quantas anotações cabem na pilha da tela de registros. */
export const MAX_ANOTACOES_REGISTROS = 6;
const LIMITE_ANOTACAO = 220;

type EncontroRegistros = Extract<TelaAgregada, { tipo: "registros" }>["registros"]["encontros"][number];

/** Escolhe o que a pilha mostra: texto repetido aparece uma vez, anotação
 *  longa é aparada na frase e, com mais anotações do que a pilha comporta,
 *  as escolhidas se espalham do começo ao fim da jornada. */
export function curarRegistros(encontros: readonly EncontroRegistros[]): EncontroRegistros[] {
  const vistos = new Set<string>();
  const notas = encontros.flatMap((e) =>
    e.trechos.flatMap((trecho) => {
      const chave = trecho.texto.trim().toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");
      if (!chave || vistos.has(chave)) return [];
      vistos.add(chave);
      const [inicio, ...resto] = dividirTexto(trecho.texto, LIMITE_ANOTACAO);
      const texto = resto.length ? inicio.replace(/[.,;:!?]+$/, "") + "…" : inicio;
      return [{ numero: e.numero, trecho: { ...trecho, texto } }];
    }),
  );
  const escolhidas =
    notas.length <= MAX_ANOTACOES_REGISTROS
      ? notas
      : Array.from({ length: MAX_ANOTACOES_REGISTROS }, (_, i) =>
          // Espalha pela jornada a partir do começo e fecha na última nota. O
          // passo arredondado de antes pulava sempre a segunda nota.
          notas[
            i === MAX_ANOTACOES_REGISTROS - 1
              ? notas.length - 1
              : Math.floor((i * notas.length) / MAX_ANOTACOES_REGISTROS)
          ],
        );
  const saida: EncontroRegistros[] = [];
  for (const { numero, trecho } of escolhidas) {
    const ultimo = saida.at(-1);
    if (ultimo?.numero === numero) ultimo.trechos.push(trecho);
    else saida.push({ numero, trechos: [trecho] });
  }
  return saida;
}

function partesDaTela(t: TelaAgregada): TelaAgregada[] {
  if (t.tipo === "numeros_trilha" && t.trilhaMomento) {
    const trilha = t.trilhaMomento;
    const comTemas = trilha.encontros.some((e) => e.tema?.trim());
    const itens = trilha.encontros.flatMap((e) => {
      if (!comTemas || !e.tema?.trim()) return e.data ? [e] : [];
      return dividirTexto(e.tema ?? "", 92).map((tema) => ({ ...e, tema }));
    });
    const paginas = distribuir(
      itens,
      (e) => 1 + Math.ceil((e.tema?.length ?? 0) / 17),
      12,
      4,
    );
    return paginas.map((encontros, i) => ({
      ...t,
      numeros: i ? null : t.numeros,
      copies: i ? [] : t.copies,
      trilhaMomento: { ...trilha, encontros },
    }));
  }
  if (t.tipo === "registros") {
    // Uma tela só: o cartão já folheia as anotações por toque. Paginar
    // repetia a pergunta "E o que mais você anotou?" a cada dois trechos.
    return [{ ...t, registros: { ...t.registros, encontros: curarRegistros(t.registros.encontros) } }];
  }
  if (t.tipo === "plano") {
    const plano = t.plano;
    const metas = plano.lista.flatMap((m) =>
      dividirTexto(m.titulo, 145).map((titulo) => ({ ...m, titulo })),
    );
    return distribuir(
      metas,
      (m) => 1 + Math.ceil(m.titulo.length / 24),
      12,
      4,
    ).map((lista) => ({ ...t, plano: { ...plano, visao: null, lista } }));
  }
  return [t];
}

export function paginarTelas(telas: TelaAgregada[]): TelaAgregada[] {
  return telas.flatMap((tela) => {
    const partes = partesDaTela(tela);
    if (!partes.length) return [tela];
    if (partes.length === 1) return partes;
    return partes.map((parte, i) => ({
      ...parte,
      id: i ? parte.id + ":pagina-" + (i + 1) : parte.id,
      tituloAcessivel:
        parte.tituloAcessivel + ", parte " + (i + 1) + " de " + partes.length,
      pagina: { atual: i + 1, total: partes.length },
    }));
  });
}
