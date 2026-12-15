import type { EtapaAgregadaId } from "@/components/retrospectiva/arte-edicao";
import { ABERTURA } from "@/lib/retrospectiva-shader/formacao";
import type {
  CartaoEdicao,
  CenaSpec,
  CenaSpecConector,
  CenaSpecCopy,
  CenaSpecMomento,
} from "./retrospectiva-edicao-cenas";
import type { RetroMomento } from "./retrospectiva-momentos";
import type { AreaRodaStory } from "./retrospectiva-stories";
import type { Trilha } from "./types";

export type PapelAgregado = "jovem" | "mentor";

export type MomentoDe<T extends RetroMomento["tipo"]> = Extract<
  RetroMomento,
  { tipo: T }
>;

/** Complementos opcionais e S1-safe para o carrossel do cartaz agregado.
 *  Guarda S1 no tipo: sem contagem de duplas/jornadas e sem nomes de jovens. */
export type DestaquesCartaoAgregado = {
  combinadosFeitos: number;
  /** Somente preenchido para papel === "jovem"; no mentor sempre vazio. */
  temasDestaque: string[];
  primeiraDataIso: string | null;
  metasAtingidas: number;
  metasTotal: number;
};

type TelaBase = {
  id: string;
  etapa: EtapaAgregadaId;
  indiceCapitulo: number | null;
  trilha: Trilha;
  papel: PapelAgregado;
  tituloAcessivel: string;
  chavesOrigem: string[];
};

export type TelaAgregada =
  | (TelaBase & {
      tipo: "abertura";
      nome: string | null;
      comecando: boolean;
      totalCapitulos: number;
      rotuloFase: string | null;
    })
  | (TelaBase & {
      tipo: "capa_capitulo";
      ehVirada: boolean;
      numeroCapitulo: number;
      totalCapitulos: number;
      capa: MomentoDe<"capa">;
      conector: CenaSpecConector | null;
      copies: CenaSpecCopy[];
    })
  | (TelaBase & {
      tipo: "numeros_trilha";
      numeros: MomentoDe<"numeros"> | null;
      trilhaMomento: MomentoDe<"trilha"> | null;
      copies: CenaSpecCopy[];
    })
  | (TelaBase & {
      tipo: "conector_liza";
      nomeLeitor: string | null;
      conectores: CenaSpecConector[];
    })
  | (TelaBase & {
      tipo: "sentimentos";
      sentimentos: MomentoDe<"sentimentos"> | null;
      copies: CenaSpecCopy[];
    })
  | (TelaBase & {
      tipo: "registros";
      registros: MomentoDe<"registros">;
    })
  | (TelaBase & {
      tipo: "competencias";
      competencias: MomentoDe<"competencias">;
    })
  | (TelaBase & {
      tipo: "roda";
      roda: MomentoDe<"roda">;
      copies: CenaSpecCopy[];
    })
  | (TelaBase & {
      tipo: "plano";
      plano: MomentoDe<"plano">;
    })
  | (TelaBase & {
      tipo: "combinados";
      combinados: MomentoDe<"combinados">;
      copies: CenaSpecCopy[];
    })
  | (TelaBase & {
      tipo: "fecho_capitulo";
      nomeLeitor: string | null;
      conector: CenaSpecConector | null;
      copies: CenaSpecCopy[];
      finalMomento: MomentoDe<"final"> | null;
    })
  | (TelaBase & {
      tipo: "card";
      payload: CartaoEdicao;
      destaques: DestaquesCartaoAgregado;
    });

/** Converte `momento: roda` (RodaDaVida inicial + formal já presentes no payload)
 *  para o contrato `AreaRodaStory[]` consumido por `CenaRodaVida`. Retorna vazio
 *  quando só uma das pontas existe (nesse caso o componente degrada limpo para deltas). */
export function momentoRodaParaAreas(
  momento: MomentoDe<"roda">,
): AreaRodaStory[] {
  if (!momento.inicial || !momento.formal) return [];
  const notasIniciais = new Map<string, number>();
  for (const quadrante of momento.inicial.quadrantes) {
    for (const area of quadrante.areas) {
      if (area.nota != null) notasIniciais.set(area.id, area.nota);
    }
  }
  const areas: AreaRodaStory[] = [];
  for (const quadrante of momento.formal.quadrantes) {
    for (const area of quadrante.areas) {
      const inicial = notasIniciais.get(area.id);
      if (inicial != null && area.nota != null) {
        areas.push({
          id: area.id,
          rotulo: area.label,
          inicial,
          formal: area.nota,
        });
      }
    }
  }
  return areas;
}

/** Calcula a duração de leitura/coreografia de cada tela agregada para a barra de progresso. */
export function duracaoDaTelaAgregada(tela: TelaAgregada): number {
  switch (tela.tipo) {
    case "abertura":
      return ABERTURA.fim;
    case "capa_capitulo":
      return tela.ehVirada ? 5400 : 5200;
    case "numeros_trilha":
      return tela.numeros ? 7200 : 6400;
    case "conector_liza":
      return tela.conectores.length > 1 ? 8200 : 6200;
    case "sentimentos":
      return 6800;
    case "registros":
      return 7600;
    case "competencias":
      return 6400;
    case "roda": {
      const areas = momentoRodaParaAreas(tela.roda).length;
      return 5200 + (areas > 1 ? Math.min(areas, 8) * 1800 : 0);
    }
    case "plano":
      return 6800;
    case "combinados":
      return 5200;
    case "fecho_capitulo":
      return 6000;
    case "card":
      return 4800;
  }
}

/** Agrupador puro de `CenaSpec[]` em `TelaAgregada[]`.
 *  Preserva todas as chaves de origem sem perder fatos nem renderizar blocos vazios,
 *  reduzindo 20–38 `CenaSpec` multi-capítulo para ~8–14 telas narrativas fluidas. */
export function agruparCenasEmTelas(
  cenas: readonly CenaSpec[],
): TelaAgregada[] {
  if (!cenas.length) return [];

  const cardCena = cenas.find(
    (cena): cena is Extract<CenaSpec, { tipo: "card" }> => cena.tipo === "card",
  );
  const papel: PapelAgregado = cardCena?.payload.papel ?? "jovem";
  const nomeLeitor: string | null =
    papel === "mentor" ? null : (cardCena?.payload.nome ?? null);

  // Agrupa cenas por índice de capítulo mantendo ordem de aparição
  const capitulosOrdenados: number[] = [];
  const porCapitulo = new Map<number, CenaSpec[]>();
  for (const cena of cenas) {
    if (cena.indiceCapitulo == null) continue;
    if (!porCapitulo.has(cena.indiceCapitulo)) {
      capitulosOrdenados.push(cena.indiceCapitulo);
      porCapitulo.set(cena.indiceCapitulo, []);
    }
    porCapitulo.get(cena.indiceCapitulo)!.push(cena);
  }

  const totalCapitulos = capitulosOrdenados.length;
  const telas: TelaAgregada[] = [];

  // Acumuladores S1-safe para o cartaz final
  let combinadosFeitos = 0;
  let metasAtingidas = 0;
  let metasTotal = 0;
  const temasSet = new Set<string>();
  let primeiraDataIso: string | null = cardCena?.payload.periodo.inicio ?? null;

  // Tela 0: Abertura geral da edição (1ª pessoa da pessoa)
  const primeiraCapa = capitulosOrdenados.length
    ? porCapitulo
        .get(capitulosOrdenados[0])
        ?.find(
          (c): c is CenaSpecMomento =>
            c.tipo === "momento" && c.momento.tipo === "capa",
        )
    : undefined;
  const trilhaInicial: Trilha =
    primeiraCapa && primeiraCapa.momento.tipo === "capa"
      ? primeiraCapa.momento.trilha
      : "dpp";

  telas.push({
    id: "tela:abertura",
    tipo: "abertura",
    etapa: "abertura",
    indiceCapitulo: null,
    trilha: trilhaInicial,
    papel,
    tituloAcessivel: "Abertura da retrospectiva",
    chavesOrigem: [],
    nome: nomeLeitor,
    comecando: (cardCena?.payload.realizados ?? 0) <= 1,
    totalCapitulos,
    rotuloFase: cardCena?.payload.rotuloFase ?? null,
  });

  for (const [posicaoCapitulo, indiceCapitulo] of capitulosOrdenados.entries()) {
    const lista = porCapitulo.get(indiceCapitulo) ?? [];
    const momentos = lista.filter(
      (c): c is CenaSpecMomento => c.tipo === "momento",
    );
    const conectores = lista.filter(
      (c): c is CenaSpecConector => c.tipo === "conector",
    );
    const copies = lista.filter((c): c is CenaSpecCopy => c.tipo === "copy");

    const acharMomento = <T extends RetroMomento["tipo"]>(tipo: T) =>
      momentos.find(
        (m): m is CenaSpecMomento & { momento: MomentoDe<T> } =>
          m.momento.tipo === tipo,
      ) ?? null;

    const capaCena = acharMomento("capa");
    const trilha: Trilha = capaCena?.momento.trilha ?? "dpp";
    const numeroCapitulo = posicaoCapitulo + 1;

    const numerosCena = acharMomento("numeros");
    const trilhaCena = acharMomento("trilha");
    const sentimentosCena = acharMomento("sentimentos");
    const registrosCena = acharMomento("registros");
    const competenciasCena = acharMomento("competencias");
    const rodaCena = acharMomento("roda");
    const planoCena = acharMomento("plano");
    const combinadosCena = acharMomento("combinados");
    const finalCena = acharMomento("final");

    // Coleta destaques S1-safe para o cartaz agregado
    if (combinadosCena) {
      combinadosFeitos += combinadosCena.momento.feitos;
    }
    if (planoCena) {
      metasAtingidas += planoCena.momento.atingidas;
      metasTotal += planoCena.momento.total;
    }
    if (papel === "jovem" && sentimentosCena) {
      for (const tema of sentimentosCena.momento.temasTop) {
        if (tema.trim()) temasSet.add(tema.trim());
      }
    }
    if (!primeiraDataIso && trilhaCena?.momento.encontros[0]?.data) {
      primeiraDataIso = trilhaCena.momento.encontros[0].data;
    }

    const conectorAbertura =
      conectores.find((c) => c.juncao === "abertura") ?? null;
    const conectoresMeio = conectores.filter(
      (c) => c.juncao === "corpo" || c.juncao === "transicao_blocos",
    );
    const conectorFecho = conectores.find((c) => c.juncao === "fecho") ?? null;

    const copiesAbertura = copies.filter(
      (c) =>
        c.cenaId === "abertura" ||
        (c.cenaId === "primeira_conversa" && !numerosCena && !trilhaCena),
    );
    const copiesNumeros = copies.filter(
      (c) =>
        (c.cenaId === "primeira_conversa" && Boolean(numerosCena || trilhaCena)) ||
        c.cenaId === "intervalo" ||
        c.cenaId === "encontros_horas",
    );
    const copiesSentimentos = copies.filter(
      (c) => c.cenaId === "assuntos" || c.cenaId === "perfil",
    );
    const copiesRoda = copies.filter((c) => c.cenaId === "roda");
    const copiesCombinados = copies.filter((c) => c.cenaId === "combinados");
    const copiesFecho = copies.filter((c) => c.cenaId === "liza");

    const inicioTelasCapitulo = telas.length;

    // 1. Capa / Virada do capítulo
    if (capaCena) {
      const ehVirada = posicaoCapitulo > 0;
      const chaves = [
        capaCena.chave,
        ...(conectorAbertura ? [conectorAbertura.chave] : []),
        ...copiesAbertura.map((c) => c.chave),
      ];
      telas.push({
        id: `tela:cap-${indiceCapitulo}:capa`,
        tipo: "capa_capitulo",
        etapa: ehVirada ? "virada_capitulo" : "intervalo",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: ehVirada
          ? `Capítulo ${numeroCapitulo}: ${trilha === "especialista" ? "Trilha especialista" : "Nova etapa"}`
          : trilha === "especialista"
            ? "Trilha especialista"
            : "Mentoria",
        chavesOrigem: chaves,
        ehVirada,
        numeroCapitulo,
        totalCapitulos,
        capa: capaCena.momento,
        conector: conectorAbertura,
        copies: copiesAbertura,
      });
    }

    // 2. Números + Trilha de encontros/sessões
    if (numerosCena || trilhaCena || copiesNumeros.length > 0) {
      const chaves = [
        ...(numerosCena ? [numerosCena.chave] : []),
        ...(trilhaCena ? [trilhaCena.chave] : []),
        ...copiesNumeros.map((c) => c.chave),
      ];
      telas.push({
        id: `tela:cap-${indiceCapitulo}:numeros`,
        tipo: "numeros_trilha",
        etapa: numerosCena ? "encontros_horas" : "primeira_conversa",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel:
          trilha === "especialista"
            ? "Sessões e ritmo da trilha"
            : "Encontros e ritmo da jornada",
        chavesOrigem: chaves,
        numeros: numerosCena?.momento ?? null,
        trilhaMomento: trilhaCena?.momento ?? null,
        copies: copiesNumeros,
      });
    }

    // 3. Interlúdio editorial da Liza (conectores corpo + transição de blocos)
    if (conectoresMeio.length > 0) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:liza`,
        tipo: "conector_liza",
        etapa: "liza",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Recado da Liza",
        chavesOrigem: conectoresMeio.map((c) => c.chave),
        nomeLeitor,
        conectores: conectoresMeio,
      });
    }

    // 4. Sentimentos, temas e avaliação
    const temSentimentosUtil =
      sentimentosCena != null &&
      (sentimentosCena.momento.media != null ||
        sentimentosCena.momento.temasTop.length > 0 ||
        sentimentosCena.momento.sentimentoTop != null ||
        sentimentosCena.momento.pctAvanceiSim != null);
    if (temSentimentosUtil || copiesSentimentos.length > 0) {
      const chaves = [
        ...(temSentimentosUtil && sentimentosCena ? [sentimentosCena.chave] : []),
        ...copiesSentimentos.map((c) => c.chave),
      ];
      telas.push({
        id: `tela:cap-${indiceCapitulo}:sentimentos`,
        tipo: "sentimentos",
        etapa: "assuntos",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel:
          papel === "mentor" ? "Como os encontros foram recebidos" : "Temas e sentimentos",
        chavesOrigem: chaves,
        sentimentos: temSentimentosUtil && sentimentosCena ? sentimentosCena.momento : null,
        copies: copiesSentimentos,
      });
    }

    // 5. Registros editoriais (mentor / staff, já podados de notas internas)
    const temTrechos =
      registrosCena != null &&
      registrosCena.momento.encontros.some((e) => e.trechos.length > 0);
    if (temTrechos && registrosCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:registros`,
        tipo: "registros",
        etapa: "registros",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Registros dos encontros",
        chavesOrigem: [registrosCena.chave],
        registros: registrosCena.momento,
      });
    }

    // 6. Competências (hoje era bloco morto retornando null)
    const temCompetencias =
      competenciasCena != null &&
      competenciasCena.momento.total > 0 &&
      (competenciasCena.momento.jaFacoBemInicio != null ||
        competenciasCena.momento.jaFacoBemFim != null);
    if (temCompetencias && competenciasCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:competencias`,
        tipo: "competencias",
        etapa: "competencias",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Evolução em competências",
        chavesOrigem: [competenciasCena.chave],
        competencias: competenciasCena.momento,
      });
    }

    // 7. Roda da Vida (reusa CenaRodaVida quando há par inicial/formal, ou deltas)
    const temRoda =
      rodaCena != null &&
      (Boolean(rodaCena.momento.inicial) ||
        Boolean(rodaCena.momento.formal) ||
        rodaCena.momento.deltas.length > 0);
    if (temRoda && rodaCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:roda`,
        tipo: "roda",
        etapa: "roda",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Roda da Vida",
        chavesOrigem: [rodaCena.chave, ...copiesRoda.map((c) => c.chave)],
        roda: rodaCena.momento,
        copies: copiesRoda,
      });
    }

    // 8. Plano de Desenvolvimento e Declaração de Visão
    const temPlano =
      planoCena != null &&
      (planoCena.momento.total > 0 || Boolean(planoCena.momento.visao));
    if (temPlano && planoCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:plano`,
        tipo: "plano",
        etapa: "plano",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: planoCena.momento.visao
          ? "Plano e Declaração de Visão"
          : "Metas do plano",
        chavesOrigem: [planoCena.chave],
        plano: planoCena.momento,
      });
    }

    // 9. Combinados
    const temCombinados =
      combinadosCena != null && combinadosCena.momento.total > 0;
    if (temCombinados && combinadosCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:combinados`,
        tipo: "combinados",
        etapa: "combinados",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Combinados cumpridos",
        chavesOrigem: [
          combinadosCena.chave,
          ...copiesCombinados.map((c) => c.chave),
        ],
        combinados: combinadosCena.momento,
        copies: copiesCombinados,
      });
    }

    // 10. Fecho do capítulo (funde conector:fecho + copy:liza + momento:final)
    // Nunca cria tela vazia só para 1 linha genérica de "final" se já há conteúdo no capítulo.
    const temConteudoFecho = Boolean(conectorFecho) || copiesFecho.length > 0;
    const capituloSemConteudo = telas.length === inicioTelasCapitulo;
    if (temConteudoFecho || (capituloSemConteudo && finalCena)) {
      const chaves = [
        ...(conectorFecho ? [conectorFecho.chave] : []),
        ...copiesFecho.map((c) => c.chave),
        ...(finalCena ? [finalCena.chave] : []),
      ];
      telas.push({
        id: `tela:cap-${indiceCapitulo}:fecho`,
        tipo: "fecho_capitulo",
        etapa: "liza",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Fecho do capítulo",
        chavesOrigem: chaves,
        nomeLeitor,
        conector: conectorFecho,
        copies: copiesFecho,
        finalMomento: finalCena?.momento ?? null,
      });
    } else if (finalCena && telas.length > inicioTelasCapitulo) {
      // Registra a chave de origem do final na última tela do capítulo sem inflar slides
      telas[telas.length - 1].chavesOrigem.push(finalCena.chave);
    }
  }

  // Tela final: Cartaz da edição (S1-safe)
  if (cardCena) {
    telas.push({
      id: "tela:card",
      tipo: "card",
      etapa: "card",
      indiceCapitulo: null,
      trilha: trilhaInicial,
      papel,
      tituloAcessivel: "Cartaz da edição",
      chavesOrigem: [cardCena.chave],
      payload: cardCena.payload,
      destaques: {
        combinadosFeitos,
        temasDestaque: papel === "jovem" ? [...temasSet].slice(0, 4) : [],
        primeiraDataIso,
        metasAtingidas,
        metasTotal,
      },
    });
  }

  return telas;
}
