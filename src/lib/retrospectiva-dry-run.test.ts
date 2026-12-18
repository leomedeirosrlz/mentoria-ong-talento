import { describe, expect, it } from "vitest";

import type { DadosRetrospectiva } from "./retrospectiva";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import type { RetroCarga } from "./retrospectiva-carga";
import {
  checklistDaEdicao,
  executarDryRunRetro,
  montarRascunhoDryRun,
} from "./retrospectiva-dry-run";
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

function cargaDe(
  capitulos: {
    duplaId: string;
    trilha?: Trilha;
    minutosEmDupla?: number | null;
    dados?: Parameters<typeof dadosCapitulo>[0];
  }[],
  papel: "jovem" | "mentor" = "jovem",
): RetroCarga {
  const edicao = comporEdicaoRetrospectiva(
    capitulos.map((capitulo) => ({
      origem: {
        duplaId: capitulo.duplaId,
        trilha: capitulo.trilha ?? "dpp",
        status: "ativa" as const,
        iniciadaEm: "2026-02-01",
        encerradaEm: null,
      },
      dados: dadosCapitulo({
        trilha: capitulo.trilha ?? "dpp",
        ...capitulo.dados,
      }),
      papel,
    })),
    { leitorId: "leitor-1", papel },
  );
  return {
    leitorId: "leitor-1",
    papel,
    fase: edicao.fase,
    multiJornada: edicao.multiJornada,
    momentos: [],
    edicao,
    jornadas: edicao.jornadas.map((bloco) => {
      const fonte = capitulos.find((c) => c.duplaId === bloco.duplaId);
      return {
        origem: bloco.origem,
        duplaId: bloco.duplaId,
        trilha: bloco.trilha,
        fase: bloco.fase,
        dados: dadosCapitulo({
          trilha: bloco.trilha,
          ...fonte?.dados,
        }),
        momentos: bloco.momentos,
        minutosEmDupla: fonte?.minutosEmDupla ?? null,
      };
    }),
  } as RetroCarga;
}

const GERADO_EM = "2026-06-01T12:00:00.000Z";

describe("montarRascunhoDryRun", () => {
  it("rascunho completo: chave/hash, sequência com origem biblioteca, checklist saudável", () => {
    const carga = cargaDe([
      { duplaId: "d1", minutosEmDupla: 300, dados: { realizados: 5 } },
    ]);
    const rascunho = montarRascunhoDryRun(
      { pessoaId: "p1", papel: "jovem", carga },
      { geradoEm: GERADO_EM },
    );

    expect(rascunho.edicao_key).toMatch(/^[0-9a-f]{24}$/);
    expect(rascunho.fontes_hash).toMatch(/^[0-9a-f]{24}$/);
    expect(rascunho.geradoEm).toBe(GERADO_EM);
    expect(rascunho.sequencia.length).toBeGreaterThan(1);
    expect(
      rascunho.conectores.every((c) => c.origem.startsWith("biblioteca:")),
    ).toBe(true);
    // Spec 034: as horas ganham tela própria e saem da fala da Liza.
    expect(
      rascunho.sequencia.find(
        (c) => c.tipo === "momento" && c.momento.tipo === "horas",
      ),
    ).toMatchObject({ momento: { minutos: 300 } });
    expect(rascunho.conectores.some((c) => c.texto.includes("5 horas"))).toBe(
      false,
    );

    for (const item of rascunho.checklist) {
      expect(item.ok, `${item.id}: ${item.detalhe}`).toBe(true);
    }
    expect(rascunho.slotsPendentes).toEqual([]);
    expect(
      rascunho.checklist.find((item) => item.id === "totais_batem")?.detalhe,
    ).toContain("5 realizados");
    expect(
      rascunho.checklist.find((item) => item.id === "tema_resolvido_ou_pergunta")
        ?.detalhe,
    ).toContain("tema resolvido");
  });

  it("não aprova a transição só porque a capa existe", () => {
    const carga = cargaDe([{ duplaId: "d1" }, { duplaId: "d2" }, { duplaId: "d3" }]);
    const r = montarRascunhoDryRun({ pessoaId: "p1", papel: "jovem", carga });
    expect(r.checklist.find(i => i.id === "transicoes_presentes")?.ok).toBe(true);
    const sequencia = r.sequencia.filter(c => c.chave !== "conector:2:abertura");
    const { checklist } = checklistDaEdicao({ carga, sequencia, conectores: r.conectores });
    expect(checklist.find(i => i.id === "transicoes_presentes")).toMatchObject({
      ok: false, detalhe: "sem transição nos capítulos 3",
    });
  });

  it("capítulo fino e multi-capítulo: checklist registra sem chamada de tema onde não há tema", () => {
    const carga = cargaDe([
      { duplaId: "d1", dados: { realizados: 2, assuntos: [] } },
      { duplaId: "d2", dados: { realizados: 3 } },
    ]);
    const rascunho = montarRascunhoDryRun(
      { pessoaId: "p1", papel: "jovem", carga },
      { geradoEm: GERADO_EM },
    );
    const tema = rascunho.checklist.find(
      (item) => item.id === "tema_resolvido_ou_pergunta",
    );
    expect(tema?.ok).toBe(true);
    expect(tema?.detalhe).toContain("cap0: sem chamada de tema");
    expect(tema?.detalhe).toContain("cap1: tema resolvido");
  });

  it("privacidade mentor: checklist verde e cartão sem contagem nem nome de jovem", () => {
    const carga = cargaDe(
      [
        { duplaId: "d1", dados: { mentoradoNome: "Ana Secreta" } },
        { duplaId: "d2", dados: { mentoradoNome: "Bia Secreta" } },
      ],
      "mentor",
    );
    const rascunho = montarRascunhoDryRun(
      { pessoaId: "m1", papel: "mentor", carga },
      { geradoEm: GERADO_EM },
    );
    const privacidade = rascunho.checklist.find(
      (item) => item.id === "privacidade_papel",
    );
    expect(privacidade?.ok).toBe(true);
    const card = rascunho.sequencia.find((cena) => cena.tipo === "card");
    expect(JSON.stringify(card)).not.toContain("Ana Secreta");
    expect(JSON.stringify(card)).not.toContain("Bia Secreta");
  });

  it("FE-1: nome de jovem vazado em texto final de conector/copy reprova a privacidade do mentor", () => {
    // estado de vazamento: a poda falhou e o nome chegou à edição (fixture
    // costurada à mão — na pipeline saudável o bloco mentor tem
    // mentoradoNome null). O nome entra no conector de transição via tema
    // de assunto: é assim que um vazamento real apareceria no texto final
    const carga = cargaDe(
      [
        {
          duplaId: "d1",
          dados: {
            assuntos: [{ id: "x", tema: "Ana Secreta no projeto", encontros: 3 }],
          },
        },
      ],
      "mentor",
    );
    const bloco = carga.edicao.jornadas[0] as { mentoradoNome: string | null };
    bloco.mentoradoNome = "Ana Secreta";
    const rascunho = montarRascunhoDryRun(
      { pessoaId: "m1", papel: "mentor", carga },
      { geradoEm: GERADO_EM },
    );
    const item = rascunho.checklist.find(
      (entry) => entry.id === "privacidade_papel",
    );
    expect(item?.ok).toBe(false);
    expect(item?.detalhe).toContain("texto final");
    // e o contraste: a mesma edição sem o vazamento passa limpa
    const sadia = cargaDe([{ duplaId: "d1" }], "mentor");
    const rascunhoSadio = montarRascunhoDryRun(
      { pessoaId: "m1", papel: "mentor", carga: sadia },
      { geradoEm: GERADO_EM },
    );
    expect(
      rascunhoSadio.checklist.find((entry) => entry.id === "privacidade_papel")
        ?.ok,
    ).toBe(true);
  });

  it("detecta primeira pessoa da leitora em texto final", () => {
    // um tema de assunto com "minha" interpola no conector de transição —
    // o checklist precisa apontar a cena, nunca deixar passar (o zero
    // mecânico da biblioteca vale para os textos FINAIS interpolados,
    // incluindo o que entra pelos slots)
    const cargaContaminada = cargaDe([
      {
        duplaId: "d1",
        dados: { assuntos: [{ id: "x", tema: "minha escola", encontros: 3 }] },
      },
    ]);
    const rascunho = montarRascunhoDryRun(
      { pessoaId: "p1", papel: "jovem", carga: cargaContaminada },
      { geradoEm: GERADO_EM },
    );
    const item = rascunho.checklist.find(
      (entry) => entry.id === "sem_primeira_pessoa_da_leitora",
    );
    expect(item?.ok).toBe(false);
    expect(item?.detalhe).toContain("conector");
  });

  it("determinismo: mesmos inputs com o mesmo geradoEm produzem o mesmo rascunho", () => {
    const carga = cargaDe([
      { duplaId: "d1", minutosEmDupla: 200, dados: { realizados: 4 } },
      { duplaId: "d2", minutosEmDupla: 90, dados: { realizados: 2 } },
    ]);
    const a = montarRascunhoDryRun(
      { pessoaId: "p1", papel: "jovem", carga },
      { geradoEm: GERADO_EM },
    );
    const b = montarRascunhoDryRun(
      { pessoaId: "p1", papel: "jovem", carga },
      { geradoEm: GERADO_EM },
    );
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.fontes_hash).toBe(b.fontes_hash);
    expect(a.edicao_key).toBe(b.edicao_key);
  });

  it("fontes_hash é detector de mudança: conteúdo novo muda o hash sem mover a chave", () => {
    // mesma janela e mesmas duplas — o que mudou foi o conteúdo (minutos):
    // a chave identifica a edição (leitor+papel+duplas+janela) e fica,
    // o hash dos fatos é o detector de mudança relevante
    const base = montarRascunhoDryRun(
      { pessoaId: "p1", papel: "jovem", carga: cargaDe([{ duplaId: "d1", dados: { realizados: 3 } }]) },
      { geradoEm: GERADO_EM },
    );
    const mudou = montarRascunhoDryRun(
      { pessoaId: "p1", papel: "jovem", carga: cargaDe([{ duplaId: "d1", minutosEmDupla: 180, dados: { realizados: 3 } }]) },
      { geradoEm: GERADO_EM },
    );
    expect(mudou.fontes_hash).not.toBe(base.fontes_hash);
    expect(mudou.edicao_key).toBe(base.edicao_key);
  });
});

describe("executarDryRunRetro — batch read-only", () => {
  it("uma edição que falha não derruba o lote — erro isolado no resultado dela", () => {
    const resultados = executarDryRunRetro(
      [
        { pessoaId: "sem-carga", papel: "jovem", carga: null },
        {
          pessoaId: "com-carga",
          papel: "jovem",
          carga: cargaDe([{ duplaId: "d1" }]),
        },
        { pessoaId: "outra-sem-carga", papel: "mentor", carga: null },
      ],
      { geradoEm: GERADO_EM },
    );
    expect(resultados).toHaveLength(3);
    expect(resultados[0]).toMatchObject({
      ok: false,
      pessoaId: "sem-carga",
      erro: "carga_ausente",
    });
    expect(resultados[1].ok).toBe(true);
    expect(resultados[2]).toMatchObject({ ok: false, pessoaId: "outra-sem-carga" });
  });

  it("batch inteiro saudável: 100% das edições listadas com rascunho", () => {
    const resultados = executarDryRunRetro(
      [
        { pessoaId: "p1", papel: "jovem", carga: cargaDe([{ duplaId: "d1" }]) },
        {
          pessoaId: "m1",
          papel: "mentor",
          carga: cargaDe([{ duplaId: "d2" }, { duplaId: "d3" }], "mentor"),
        },
      ],
      { geradoEm: GERADO_EM },
    );
    expect(resultados.every((resultado) => resultado.ok)).toBe(true);
  });

  it("determinismo do lote: mesma entrada, mesma saída bit a bit", () => {
    const pares = [
      { pessoaId: "p1", papel: "jovem" as const, carga: cargaDe([{ duplaId: "d1" }]) },
    ];
    const a = executarDryRunRetro(pares, { geradoEm: GERADO_EM });
    const b = executarDryRunRetro(pares, { geradoEm: GERADO_EM });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
