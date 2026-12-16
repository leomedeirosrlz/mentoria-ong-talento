import { describe, expect, it } from "vitest";

import { lerRoteiroSalvo } from "./retrospectiva-roteiro";
import { agruparCenasEmTelas } from "./retrospectiva-agregada-telas";
import type { DadosRetrospectiva } from "./retrospectiva";
import {
  comporEdicaoRetrospectiva,
  type EdicaoRetrospectiva,
} from "./retrospectiva-edicao";
import {
  adaptarEdicaoParaCenas,
  montarCopyDosCapitulos,
  montarSequenciaDaEdicao,
  projetarCartaoEdicao,
  type CenaSpec,
} from "./retrospectiva-edicao-cenas";
import { selecionarConectoresRetro } from "./retrospectiva-conectores";
import type { RetroCarga } from "./retrospectiva-carga";
import type { RetroJornadaFonte } from "./retrospectiva-engine-fatos";
import type { Trilha } from "./types";

function dadosCapitulo({
  realizados = 3,
  inicio = "2026-02-12",
  fim = null as string | null,
  trilha = "dpp" as Trilha,
  mentoradoNome = "Ana Silva",
  assuntos = [{ id: "estudos", tema: "Estudos", encontros: 2 }],
}: {
  realizados?: number;
  inicio?: string | null;
  fim?: string | null;
  trilha?: Trilha;
  mentoradoNome?: string;
  assuntos?: { id: string; tema: string; encontros: number }[];
} = {}): DadosRetrospectiva {
  const encontros = Array.from({ length: realizados }, (_, indice) => ({
    numero: indice + 1,
    data: `2026-0${Math.min(indice + 2, 9)}-1${Math.min(indice, 8)}`,
    tema: "Estudos",
    avaliacao: null,
    trechos: [],
  }));
  return {
    inicioTurma: null,
    conversas: {
      assuntos: assuntos.map((a) => ({ ...a, numeros: [1] })),
      persona: null,
    },
    fase: "parcial",
    desbloqueada: false,
    resumo: {
      mentorNome: "Marta Mentor",
      mentoradoNome,
      trilha,
      status: "ativa",
      inicio,
      fim,
      realizados,
      total: 16,
      esperados: realizados,
      mediaAvaliacao: null,
      ultimosRegistros: [],
      combinadosFeitos: 0,
      combinadosTotal: 0,
      pdm: null,
      avaliacaoJovem: null,
    },
    encontros,
    combinados: [],
    roda: null,
    checklist: null,
    pdm: null,
    starSeries: null,
  } as DadosRetrospectiva;
}

function edicaoDe(
  capitulos: {
    duplaId: string;
    trilha?: Trilha;
    dados?: Parameters<typeof dadosCapitulo>[0];
  }[],
  papel: "jovem" | "mentor" = "jovem",
): EdicaoRetrospectiva {
  return comporEdicaoRetrospectiva(
    capitulos.map((capitulo) => ({
      origem: {
        duplaId: capitulo.duplaId,
        trilha: capitulo.trilha ?? "dpp",
        status: "ativa" as const,
        iniciadaEm: "2026-02-01",
        encerradaEm: null,
      },
      dados: dadosCapitulo({ trilha: capitulo.trilha ?? "dpp", ...capitulo.dados }),
      papel,
    })),
    { leitorId: "leitor-1", papel },
  );
}

function cargaDe(
  capitulos: {
    duplaId: string;
    trilha?: Trilha;
    minutosEmDupla?: number | null;
    dados?: Parameters<typeof dadosCapitulo>[0];
  }[],
  papel: "jovem" | "mentor" = "jovem",
): RetroCarga {
  const edicao = edicaoDe(capitulos, papel);
  return {
    leitorId: "leitor-1",
    papel,
    fase: edicao.fase,
    multiJornada: edicao.multiJornada,
    momentos: [],
    edicao,
    jornadas: edicao.jornadas.map((bloco) => {
      const fonte = capitulos.find((c) => c.duplaId === bloco.duplaId);
      const dados = dadosCapitulo({
        trilha: bloco.trilha,
        ...fonte?.dados,
      });
      return {
        origem: bloco.origem,
        duplaId: bloco.duplaId,
        trilha: bloco.trilha,
        fase: bloco.fase,
        dados,
        momentos: bloco.momentos,
        minutosEmDupla: fonte?.minutosEmDupla ?? null,
      };
    }),
  } as RetroCarga;
}

function tiposNaOrdem(cenas: CenaSpec[], indiceCapitulo: number) {
  return cenas
    .filter((cena) => cena.indiceCapitulo === indiceCapitulo)
    .map((cena) =>
      cena.tipo === "conector"
        ? `conector:${cena.juncao}`
        : cena.tipo === "copy"
          ? `copy:${cena.cenaId}`
          : cena.tipo === "momento"
            ? `momento:${cena.tipoMomento}`
            : "card",
    );
}

describe("adaptador edição -> CenaSpec", () => {
  it("capítulo renderiza capa, conectores nas junções, copy e fecho na ordem das âncoras", () => {
    const carga = cargaDe([{ duplaId: "d1", minutosEmDupla: 240, dados: { realizados: 5 } }]);
    const { cenas } = montarSequenciaDaEdicao(carga);
    const ordem = tiposNaOrdem(cenas, 0);

    expect(ordem[0]).toBe("momento:capa");
    expect(ordem[1]).toBe("conector:abertura");
    const posHoras = ordem.indexOf("momento:horas");
    const posTransicao = ordem.indexOf("conector:transicao_blocos");
    const posFecho = ordem.indexOf("conector:fecho");
    const posFinal = ordem.indexOf("momento:final");
    // Spec 034: as horas viram destaque colado nos totais e a fala de tempo
    // da Liza (J4) sai, porque cada fato alimenta uma tela só. J3 vem
    // depois, J5 antes do fechamento do capítulo.
    expect(posHoras).toBe(ordem.indexOf("momento:trilha") + 1);
    expect(ordem).not.toContain("conector:corpo");
    expect(posTransicao).toBeGreaterThan(posHoras);
    expect(posFecho).toBeGreaterThan(posTransicao);
    expect(posFinal).toBeGreaterThan(posFecho);
    // um conector por junção
    expect(ordem.filter((item) => item === "conector:abertura")).toHaveLength(1);
    expect(ordem.filter((item) => item === "conector:fecho")).toHaveLength(1);
  });

  it("edição multi-capítulo mantém capítulos separados e na ordem da composição", () => {
    const carga = cargaDe([
      { duplaId: "d1" },
      { duplaId: "d2" },
    ]);
    const { cenas } = montarSequenciaDaEdicao(carga);
    const indices = cenas
      .filter((cena) => cena.indiceCapitulo != null)
      .map((cena) => cena.indiceCapitulo);
    const primeiroCap2 = indices.indexOf(1);
    expect(primeiroCap2).toBeGreaterThan(0);
    expect(indices.slice(0, primeiroCap2).every((i) => i === 0)).toBe(true);
    // rematch no segundo capítulo
    const abertura2 = cenas.find(
      (cena) =>
        cena.tipo === "conector" &&
        cena.indiceCapitulo === 1 &&
        cena.juncao === "abertura",
    );
    expect(abertura2?.tipo === "conector" && abertura2.bibliotecaId).toBe(
      "biblioteca:jovem:roteiro-virada:1",
    );
  });

  for (const papel of ["jovem", "mentor"] as const) {
    for (const trilha of ["dpp", "especialista"] as const) {
      it(`abre cada capítulo de ${papel} em ${trilha}, inclusive na v7`, () => {
        const carga = cargaDe(Array.from({ length: 8 }, (_, i) => ({
          duplaId: "d" + i, trilha, dados: { realizados: 2, assuntos: [] },
        })), papel);
        const { cenas, copyPorCapitulo, omissoesConectores } = montarSequenciaDaEdicao(carga);
        expect(omissoesConectores.some(c => c.juncao === "abertura")).toBe(false);
        const antiga = cenas.map(c => c.tipo === "conector" && c.juncao === "abertura"
          ? { ...c, bibliotecaId: `biblioteca:${papel}:transicao-capitulos-rematch:1`, texto: "Antiga" }
          : c);
        const restaurada = lerRoteiroSalvo({ sequencia: antiga, copyPorCapitulo });
        for (const lista of [cenas, restaurada]) {
          const capas = agruparCenasEmTelas(lista).filter(t => t.tipo === "capa_capitulo");
          expect(capas).toHaveLength(8);
          const textos = capas.map(t => t.conector?.texto);
          expect(textos.every(t => t && t !== "Antiga")).toBe(true);
          expect(new Set(textos).size).toBe(capas.length);
          expect(lista.filter(c => c.tipo === "conector" && c.juncao === "fecho")).toHaveLength(1);
        }
      });
    }
  }

  it("origem biblioteca:{id} e junção viajam como metadado no item conector", () => {
    const carga = cargaDe([{ duplaId: "d1" }]);
    const { cenas } = montarSequenciaDaEdicao(carga);
    const conector = cenas.find((cena) => cena.tipo === "conector");
    expect(conector?.tipo === "conector" && conector.bibliotecaId).toMatch(
      /^biblioteca:jovem:/,
    );
    expect(conector?.tipo === "conector" && conector.juncao).toBeTruthy();
  });

  it("cena suprimida pelo dedup C2 não entra na sequência", () => {
    const edicao = edicaoDe([{ duplaId: "d1", dados: { realizados: 5 } }]);
    const capitulos = [
      {
        indice: 0,
        duplaId: "d1",
        trilha: "dpp" as const,
        jornadas: [
          { duplaId: "d1", dados: dadosCapitulo({ realizados: 5 }) } as RetroJornadaFonte,
        ],
      },
    ];
    const copyPorCapitulo = montarCopyDosCapitulos(capitulos, "jovem");
    // sem horas: corpo cai em completo:2 "Uma conversa puxou a outra.";
    // força uma cena de copy com o mesmo texto para o dedup morder
    const capitulo0 = copyPorCapitulo[0];
    const alvo = {
      cena_id: "intervalo" as const,
      texto: "Uma conversa puxou a outra.",
      fato_origem: "encontros:contagem",
      confianca: "alta" as const,
      origem: "modelo" as const,
    };
    capitulo0.cenas.push(alvo);
    const conectores = selecionarConectoresRetro({
      papel: "jovem",
      capitulos,
      cenas: capitulo0.cenas.map((cena) => ({
        cena_id: cena.cena_id,
        texto: cena.texto,
        duplaId: "d1",
        indiceCapitulo: 0,
      })),
    });
    expect(conectores.cenasSuprimidas.length).toBeGreaterThan(0);
    const controle = adaptarEdicaoParaCenas(edicao, copyPorCapitulo,
      { ...conectores, cenasSuprimidas: [] }, "jovem");
    expect(controle.some(c => c.tipo === "copy" && c.texto === alvo.texto)).toBe(true);
    const sequencia = adaptarEdicaoParaCenas(edicao, copyPorCapitulo, conectores, "jovem");
    const copiesComVerbatim = sequencia.filter(
      (cena) => cena.tipo === "copy" && cena.texto === "Uma conversa puxou a outra.",
    );
    expect(copiesComVerbatim).toHaveLength(0);
    // e o conector segue presente
    const corpo = sequencia.find(
      (cena) => cena.tipo === "conector" && cena.juncao === "corpo",
    );
    expect(corpo?.tipo === "conector" && corpo.texto).toBe(
      "Uma conversa puxou a outra.",
    );
  });

  it("edição real produz sequência além do mínimo — o fallback do wiring só morde em composição vazia", () => {
    // o wiring da página cai no legado quando não há sequência além do
    // cartão; este invariante tranca que edição com conteúdo nunca cai
    const carga = cargaDe([{ duplaId: "d1" }]);
    const { cenas } = montarSequenciaDaEdicao(carga);
    expect(cenas.length).toBeGreaterThan(1);
    expect(cenas.some((cena) => cena.tipo === "conector")).toBe(true);
    expect(cenas.some((cena) => cena.tipo === "momento")).toBe(true);
  });

  it("capítulo zerado nem chega à seleção — a composição filtra antes, e o saudável fica em pé", () => {
    // CORTE=2 governa exibição: a dupla sem realizados é filtrada na
    // composição, então a supressão G3 da seleção é defesa em profundidade
    // para o estágio puro — no pipeline real o capítulo nem existe
    const carga = cargaDe([
      { duplaId: "d1", dados: { realizados: 0 } },
      { duplaId: "d2", dados: { realizados: 3 } },
    ]);
    const { cenas } = montarSequenciaDaEdicao(carga);
    expect(cenas.length).toBeGreaterThan(1);
    const capitulosPresentes = new Set(
      cenas.map((cena) => cena.indiceCapitulo).filter((i) => i != null),
    );
    expect(capitulosPresentes.size).toBe(1);
    expect(
      cenas.some(
        (cena) => cena.tipo === "conector" && cena.juncao === "fecho",
      ),
    ).toBe(true);
  });

  it("não publica totais ou datas de uma tela desatualizada", () => {
    const carga = cargaDe([{ duplaId: "d1" }]);
    const bloco = carga.edicao.jornadas[0];
    const numeros = bloco.momentos.find(m => m.tipo === "numeros");
    const trilha = bloco.momentos.find(m => m.tipo === "trilha");
    if (!numeros || !trilha) throw new Error("Faltam números ou trilha");
    numeros.realizados = 99;
    trilha.encontros[0].data = "2001-01-01";
    carga.edicao.totais.realizados = 99;
    const { cenas } = montarSequenciaDaEdicao(carga);
    expect(cenas.at(-1)).toMatchObject({ payload: {
      realizados: 3, periodo: { inicio: "2026-02-10", fim: "2026-04-12" },
    } });
    expect(JSON.stringify(cenas)).not.toContain("2001-01-01");
    expect(numeros.realizados).toBe(99);
  });

  it("edição termina no cartão projetado", () => {
    const carga = cargaDe([{ duplaId: "d1" }]);
    const { cenas } = montarSequenciaDaEdicao(carga);
    const ultima = cenas.at(-1);
    expect(ultima?.tipo).toBe("card");
  });
});

describe("guarda S1 do cartão", () => {
  it("mentor com 2+ duplas: payload sem a chave jornadas e sem nome de jovem", () => {
    const edicao = edicaoDe(
      [
        { duplaId: "d1", dados: { mentoradoNome: "Ana Silva" } },
        { duplaId: "d2", dados: { mentoradoNome: "Bia Costa" } },
      ],
      "mentor",
    );
    expect(edicao.totais.jornadas).toBeGreaterThanOrEqual(2);
    const payload = projetarCartaoEdicao(edicao, "mentor");
    expect("jornadas" in payload).toBe(false);
    expect(payload.nome).toBeNull();
    const serializado = JSON.stringify(payload);
    expect(serializado).not.toContain("Ana Silva");
    expect(serializado).not.toContain("Bia Costa");
  });

  it("jovem não é afetada: jornadas e próprio nome presentes", () => {
    const edicao = edicaoDe([{ duplaId: "d1" }], "jovem");
    const payload = projetarCartaoEdicao(edicao, "jovem");
    expect("jornadas" in payload).toBe(true);
    if (payload.papel === "jovem") {
      expect(payload.jornadas).toBe(edicao.totais.jornadas);
    }
  });

  it("mentor: projeção não carrega nenhum nome de capítulo", () => {
    const { cenas } = montarSequenciaDaEdicao(
      cargaDe(
        [
          { duplaId: "d1", dados: { mentoradoNome: "Ana Silva" } },
          { duplaId: "d2", dados: { mentoradoNome: "Bia Costa" } },
        ],
        "mentor",
      ),
    );
    const card = cenas.find((cena) => cena.tipo === "card");
    expect(card).toBeDefined();
    expect(JSON.stringify(card)).not.toContain("Ana Silva");
    expect(JSON.stringify(card)).not.toContain("Bia Costa");
  });
});
