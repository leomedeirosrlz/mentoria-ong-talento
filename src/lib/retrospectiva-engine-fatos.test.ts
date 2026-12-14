import { describe, expect, it } from "vitest";

import type { FormularioCampo } from "./forms/schema";
import type { DadosRetrospectiva } from "./retrospectiva";
import {
  calcularEdicaoKey,
  montarContextoProvedor,
  montarEntradaEdicao,
  rodaEntradaDaAplicacao,
  validarRodaRetro,
  type RetroFonteEdicao,
  type RetroJornadaFonte,
} from "./retrospectiva-engine-fatos";

const GERADO = "2026-12-09T12:00:00.000Z";

function dadosBase(overrides: Partial<DadosRetrospectiva> = {}): DadosRetrospectiva {
  return {
    inicioTurma: "2026-02-10",
    conversas: {
      assuntos: [
        {
          id: "estudos",
          tema: "Estudos",
          encontros: 2,
          numeros: [1, 3],
        },
      ],
      persona: {
        id: "estudos",
        nome: "Caça-porquês",
        frase: "Vocês conversaram bastante sobre o que aprender e como estudar.",
      },
    },
    fase: "parcial",
    desbloqueada: false,
    resumo: {
      mentorNome: "Marta Mentor",
      mentoradoNome: "Ana Silva",
      trilha: "dpp",
      status: "ativa",
      inicio: "2026-02-12",
      fim: null,
      realizados: 3,
      total: 16,
      esperados: 3,
      mediaAvaliacao: null,
      ultimosRegistros: [],
      combinadosFeitos: 1,
      combinadosTotal: 2,
      pdm: null,
      avaliacaoJovem: {
        n: 3,
        media: 4.5,
        trajetoria: { primeiro: 4, ultimo: 5 },
        temasTop: ["estudos"],
      },
    },
    encontros: [
      {
        numero: 1,
        data: "2026-02-12",
        tema: "Projeto de vida e escola",
        avaliacao: null,
        trechos: [
          {
            rotulo: "Reflexões",
            texto: "conteudo interno do mentor que nao pode vazar",
          },
          {
            rotulo: "Observações",
            texto: "observacao interna sigilosa",
          },
        ],
      },
      {
        numero: 2,
        data: "2026-02-19",
        tema: "Rotina de estudos",
        avaliacao: null,
        trechos: [],
      },
      {
        numero: 3,
        data: "2026-02-26",
        tema: "Escola e carreira",
        avaliacao: null,
        trechos: [],
      },
    ],
    combinados: [
      {
        descricao: "Ler um capítulo por semana",
        responsavel: "mentorado",
        numero: 1,
        prazo: null,
        status: "feito",
        feitoEm: "2026-03-01",
      },
      {
        descricao: "Montar um cronograma",
        responsavel: "mentorado",
        numero: 2,
        prazo: null,
        status: "pendente",
        feitoEm: null,
      },
    ],
    roda: null,
    checklist: null,
    pdm: {
      total: 2,
      atingidas: 1,
      atingidasLista: [
        { titulo: "Terminar o curso de inglês", atingidaEm: "2026-05-01" },
      ],
    },
    starSeries: null,
    ...overrides,
  };
}

function jornadaBase(
  duplaId = "dupla-1",
  dados = dadosBase(),
): RetroJornadaFonte {
  return {
    duplaId,
    dados,
    turma: "Turma 2026",
    visao: "Quero estudar e abrir caminhos para minha família.",
    minutosEmDupla: 180,
    atividade: {
      visitas: ["2026-02-12", "2026-02-19", "2026-02-26"],
      materiais: 4,
      mensagensLiza: 7,
    },
    avaliacoes: [
      { numero: 1, estrelas: 4, sentimento: "confiante", avancei: "sim" },
      { numero: 2, estrelas: 5, sentimento: "confiante", avancei: "sim" },
    ],
  };
}

function entradaBase(
  papel: "jovem" | "mentor" | "coordenacao" | "especialista" = "jovem",
  jornadas: RetroJornadaFonte[] = [jornadaBase()],
): RetroFonteEdicao {
  return {
    profileId: "profile-jovem",
    leitor: { profile_id: `profile-${papel}`, papel },
    jornadas,
    geradoEm: GERADO,
  };
}

describe("montarEntradaEdicao", () => {
  it("monta fatos estáveis por papel e slots locais sem registros internos", () => {
    const entrada = montarEntradaEdicao(entradaBase());

    expect(entrada.versao).toBe(1);
    expect(entrada.leitor).toEqual({
      profile_id: "profile-jovem",
      papel: "jovem",
    });
    expect(entrada.edicao_key).toMatch(/^[a-f0-9]{24}$/);
    expect(entrada.fontes_hash).toMatch(/^[a-f0-9]{24}$/);
    expect(Object.values(entrada.fatos).map((f) => f.ref)).toEqual(
      expect.arrayContaining([
        "edicao:periodo",
        "encontros:contagem",
        "encontro:primeiro",
        "tempo:total",
        "assunto:estudos",
        "persona:estudos",
        "combinados:contagem",
        "combinado:1",
        "pdm:contagem",
        "pdm:1",
        "pdm:visao",
        "avaliacao:resumo",
        "atividade:semanas",
        "atividade:materiais",
        "liza:mensagens",
      ]),
    );
    expect(entrada.slots_locais).toMatchObject({
      primeiro_nome: "Ana",
      turma: "Turma 2026",
      tema_primeiro: "Projeto de vida e escola",
      titulo_meta: "Terminar o curso de inglês",
      titulo_combinado: "Ler um capítulo por semana",
      encontros_realizados: "3",
      encontros_total: "16",
      combinados_feitos: "1",
      combinados_total: "2",
      mensagens_liza: "7",
      materiais_explorados: "4",
    });

    const serializado = JSON.stringify(entrada);
    expect(serializado).not.toContain("conteudo interno do mentor");
    expect(serializado).not.toContain("observacao interna sigilosa");
    expect(serializado).not.toContain("Reflexões");
  });

  it("mantém hash estável à reordenação incidental e sensível a mudança factual", () => {
    const segunda = dadosBase({
      resumo: { ...dadosBase().resumo, mentoradoNome: "Bia Souza" },
    });
    const input = entradaBase("coordenacao", [
      jornadaBase("dupla-b", segunda),
      jornadaBase("dupla-a"),
    ]);
    const original = montarEntradaEdicao(input);
    const reordenado = montarEntradaEdicao({
      ...input,
      jornadas: [...input.jornadas].reverse(),
    });

    expect(reordenado.edicao_key).toBe(original.edicao_key);
    expect(reordenado.fontes_hash).toBe(original.fontes_hash);

    const mudou = montarEntradaEdicao({
      ...input,
      jornadas: input.jornadas.map((j, indice) =>
        indice === 0
          ? {
              ...j,
              dados: {
                ...j.dados,
                combinados: [
                  ...j.dados.combinados,
                  {
                    descricao: "Novo combinado",
                    responsavel: "mentorado",
                    numero: 3,
                    prazo: null,
                    status: "pendente" as const,
                    feitoEm: null,
                  },
                ],
              },
            }
          : j,
      ),
    });
    expect(mudou.fontes_hash).not.toBe(original.fontes_hash);
  });

  it("muda a chave da edição por leitor e papel", () => {
    const jovem = montarEntradaEdicao(entradaBase("jovem"));
    const mentor = montarEntradaEdicao(entradaBase("mentor"));
    expect(jovem.edicao_key).not.toBe(mentor.edicao_key);

    const manualA = calcularEdicaoKey({
      leitor: { profile_id: "leitor", papel: "jovem" },
      jornadas: [{ duplaId: "d2", trilha: "dpp" }, { duplaId: "d1", trilha: "dpp" }],
      janela: { inicio: "2026-01-01", fim: null },
    });
    const manualB = calcularEdicaoKey({
      leitor: { profile_id: "leitor", papel: "jovem" },
      jornadas: [{ duplaId: "d1", trilha: "dpp" }, { duplaId: "d2", trilha: "dpp" }],
      janela: { inicio: "2026-01-01", fim: null },
    });
    expect(manualA).toBe(manualB);
  });

  it("limita visão e detalhes de avaliação ao recorte que o papel já vê", () => {
    const jovem = montarEntradaEdicao(entradaBase("jovem"));
    const mentor = montarEntradaEdicao(entradaBase("mentor"));

    expect(Object.values(jovem.fatos).some((f) => f.ref === "pdm:visao")).toBe(true);
    expect(Object.values(mentor.fatos).some((f) => f.ref === "pdm:visao")).toBe(false);

    const avaliacaoMentor = Object.values(mentor.fatos).find(
      (f) => f.ref === "avaliacao:resumo",
    );
    expect(avaliacaoMentor?.valores.temas_top).toBeNull();
    expect(avaliacaoMentor?.valores.sentimentos_top).toBeNull();
    expect(avaliacaoMentor?.valores.media).toBe(4.5);
  });

  it("marca multi-jornada como pendente sem deixar fato elegível para mistura", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [jornadaBase("dupla-a"), jornadaBase("dupla-b")]),
    );
    expect(entrada.exclusao).toEqual({ motivo: "multi_jornada_pendente" });
    expect(Object.values(entrada.fatos).every((f) => !f.elegivel)).toBe(true);
    const contexto = montarContextoProvedor(entrada, ["intervalo"]);
    expect(contexto.cenas[0].fatos).toEqual([]);
  });
});

describe("montarContextoProvedor", () => {
  it("inclui nome, tema, meta, combinado e visão permitidos, sem registros internos", () => {
    const entrada = montarEntradaEdicao(entradaBase());
    const contexto = montarContextoProvedor(entrada, [
      "abertura",
      "primeira_conversa",
      "intervalo",
      "encontros_horas",
      "assuntos",
      "perfil",
      "combinados",
      "liza",
    ]);
    const json = JSON.stringify(contexto);

    expect(json).toContain("Ana");
    expect(json).toContain("Projeto de vida e escola");
    expect(json).toContain("Terminar o curso de inglês");
    expect(json).toContain("Ler um capítulo por semana");
    expect(json).toContain("Quero estudar e abrir caminhos");
    expect(json).not.toContain("conteudo interno do mentor");
    expect(json).not.toContain("observacao interna sigilosa");
    expect(json).not.toContain("pedido de apoio");
    expect(contexto).not.toHaveProperty("slots_locais");

    const combinados = contexto.cenas.find((c) => c.cena_id === "combinados");
    expect(combinados?.fatos.map((f) => f.ref)).toEqual([
      "combinado:1",
      "combinado:2",
      "combinados:contagem",
    ]);
  });
});

function camposRoda(total = 16): FormularioCampo[] {
  return [
    ...Array.from({ length: total }, (_, indice) => ({
      id: `area_${indice + 1}`,
      tipo: "escala_1_10" as const,
      label: `Área ${indice + 1}`,
      obrigatorio: true,
    })),
    {
      id: "reflexao",
      tipo: "texto_longo" as const,
      label: "Reflexão",
      obrigatorio: true,
    },
  ];
}

function aplicacaoRoda(
  campos: FormularioCampo[],
  nota: (indice: number) => number,
  reflexao = "Foi importante perceber minhas prioridades com clareza.",
) {
  const respostas = Object.fromEntries([
    ...campos
      .filter((c) => c.tipo === "escala_1_10")
      .map((c, indice) => [c.id, nota(indice)]),
    ["reflexao", reflexao],
  ]);
  return {
    respostas,
    respondidoEm: "2026-06-01",
  };
}

function entradaRodaValida() {
  const campos = camposRoda();
  const inicial = rodaEntradaDaAplicacao(
    campos,
    aplicacaoRoda(campos, () => 5),
  );
  const formal = rodaEntradaDaAplicacao(
    campos,
    aplicacaoRoda(campos, (indice) => (indice === 0 ? 8 : 5)),
  );
  return { campos, inicial: inicial!, formal: formal! };
}

describe("validarRodaRetro", () => {
  it("aceita par completo com delta factual mínimo", () => {
    const { inicial, formal } = entradaRodaValida();
    const validacao = validarRodaRetro(inicial, formal);
    expect(validacao).toEqual({
      status: "ok",
      deltas: [{ ref: "roda:area_1", area: "area_1", de: 5, para: 8 }],
    });
  });

  it("rejeita par ausente", () => {
    const { inicial } = entradaRodaValida();
    expect(validarRodaRetro(inicial, null)).toEqual({
      status: "invalida",
      motivo: "sem_par",
    });
  });

  it("rejeita estrutura divergente", () => {
    const { inicial, formal } = entradaRodaValida();
    const divergente = structuredClone(formal);
    divergente.roda!.quadrantes[0].areas[0].id = "outra_area";
    expect(validarRodaRetro(inicial, divergente)).toEqual({
      status: "invalida",
      motivo: "estrutura_divergente",
    });
  });

  it("rejeita respostas incompletas", () => {
    const { inicial, formal } = entradaRodaValida();
    const incompleta = structuredClone(formal);
    incompleta.roda!.quadrantes[0].areas[0].nota = null;
    incompleta.roda!.respondidas -= 1;
    expect(validarRodaRetro(inicial, incompleta)).toEqual({
      status: "invalida",
      motivo: "respostas_incompletas",
    });
  });

  it("rejeita nota fora da escala ou quebrada", () => {
    const { inicial, formal } = entradaRodaValida();
    const invalida = structuredClone(formal);
    invalida.roda!.quadrantes[0].areas[0].nota = 8.5;
    expect(validarRodaRetro(inicial, invalida)).toEqual({
      status: "invalida",
      motivo: "nota_invalida",
    });
  });

  it("rejeita reflexão insuficiente sem ler o conteúdo como fato", () => {
    const { campos } = entradaRodaValida();
    const inicial = rodaEntradaDaAplicacao(
      campos,
      aplicacaoRoda(campos, () => 5),
    )!;
    const formalCurto = rodaEntradaDaAplicacao(
      campos,
      aplicacaoRoda(campos, (i) => (i === 0 ? 8 : 5), "curta demais"),
    )!;
    expect(validarRodaRetro(inicial, formalCurto)).toEqual({
      status: "invalida",
      motivo: "reflexao_insuficiente",
    });
  });

  it("rejeita delta positivo menor que dois", () => {
    const { campos } = entradaRodaValida();
    const inicial = rodaEntradaDaAplicacao(
      campos,
      aplicacaoRoda(campos, () => 5),
    )!;
    const formal = rodaEntradaDaAplicacao(
      campos,
      aplicacaoRoda(campos, (i) => (i === 0 ? 6 : 5)),
    )!;
    expect(validarRodaRetro(inicial, formal)).toEqual({
      status: "invalida",
      motivo: "sem_delta_minimo",
    });
  });
});
