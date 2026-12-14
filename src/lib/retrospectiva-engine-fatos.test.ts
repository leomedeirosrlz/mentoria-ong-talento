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

describe("montarSlotsCapitulo (biblioteca v7, D1/D2)", () => {
  it("período pontual: mesmo mês vira 'em {mês} de {ano}'", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const slots = montarSlotsCapitulo([jornadaBase()], "jovem");
    // inicio 2026-02-12, fim 2026-02-26 (último encontro): mesma janela mensal.
    expect(slots.periodo).toBe("em fevereiro de 2026");
  });

  it("período intervalar no mesmo ano: 'entre {mês} e {mês} de {ano}'", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const dados = dadosBase({
      encontros: [
        { numero: 1, data: "2026-02-12", tema: "Escola", avaliacao: null, trechos: [] },
        { numero: 2, data: "2026-05-20", tema: "Escola", avaliacao: null, trechos: [] },
      ],
    });
    const slots = montarSlotsCapitulo([jornadaBase("dupla-1", dados)], "jovem");
    expect(slots.periodo).toBe("entre fevereiro e maio de 2026");
  });

  it("período entre anos distintos repete o ano nas duas pontas", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const dados = dadosBase({
      resumo: { ...dadosBase().resumo, inicio: "2025-11-10" },
      encontros: [
        { numero: 1, data: "2025-11-10", tema: "Escola", avaliacao: null, trechos: [] },
        { numero: 2, data: "2026-03-04", tema: "Escola", avaliacao: null, trechos: [] },
      ],
    });
    const slots = montarSlotsCapitulo([jornadaBase("dupla-1", dados)], "jovem");
    expect(slots.periodo).toBe("entre novembro de 2025 e março de 2026");
  });

  it("sem janela válida o período é indisponível (chave ausente)", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const dados = dadosBase({
      resumo: { ...dadosBase().resumo, inicio: null, fim: null },
      encontros: [],
    });
    const slots = montarSlotsCapitulo([jornadaBase("dupla-1", dados)], "jovem");
    expect(slots.periodo).toBeUndefined();
  });

  it("horas_de_encontro formata 1h, 12h e 45min com unidade e plural", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const com = (minutos: number) => ({
      ...jornadaBase(),
      minutosEmDupla: minutos,
    });
    expect(montarSlotsCapitulo([com(60)], "jovem").horas_de_encontro).toBe("1 hora");
    expect(montarSlotsCapitulo([com(720)], "jovem").horas_de_encontro).toBe("12 horas");
    expect(montarSlotsCapitulo([com(45)], "jovem").horas_de_encontro).toBe("45 minutos");
    expect(montarSlotsCapitulo([com(90)], "jovem").horas_de_encontro).toBe("1 hora e 30 minutos");
  });

  it("horas_de_encontro soma minutos das jornadas do capítulo antes de formatar", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const a = { ...jornadaBase("dupla-a"), minutosEmDupla: 180 };
    const b = { ...jornadaBase("dupla-b"), minutosEmDupla: 60 };
    // soma 240 minutos => "4 horas", nunca "3 horas" + "1 hora" concatenadas.
    expect(montarSlotsCapitulo([a, b], "jovem").horas_de_encontro).toBe("4 horas");
  });

  it("tema_principal sai com vencedor claro e some no empate", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    // base: estudos com 2 encontros, único assunto => vencedor claro.
    expect(montarSlotsCapitulo([jornadaBase()], "jovem").tema_principal).toBe("Estudos");

    const empatado = dadosBase({
      conversas: {
        assuntos: [
          { id: "estudos", tema: "Estudos", encontros: 2, numeros: [1, 3] },
          { id: "carreira", tema: "Carreira", encontros: 2, numeros: [2, 4] },
        ],
        persona: {
          id: "repertorio",
          nome: "Mil assuntos",
          frase: "Não deu pra escolher um só: os assuntos ficaram empatados.",
        },
      },
    });
    const slots = montarSlotsCapitulo([jornadaBase("dupla-1", empatado)], "jovem");
    expect(slots.tema_principal).toBeUndefined();
    // persona nunca vira tema, nem no empate nem com vencedor.
    expect(JSON.stringify(slots)).not.toContain("Mil assuntos");
  });

  it("sem assunto registrado o tema é indisponível", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const dados = dadosBase({ conversas: { assuntos: [], persona: null } });
    expect(montarSlotsCapitulo([jornadaBase("dupla-1", dados)], "jovem").tema_principal).toBeUndefined();
  });

  it("encontros_realizados é o inteiro cru, sem unidade nem plural", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const slots = montarSlotsCapitulo([jornadaBase()], "jovem");
    expect(slots.encontros_realizados).toBe("3");
  });

  it("capítulo não vaza fato de outro capítulo", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const dadosB = dadosBase({
      conversas: {
        assuntos: [{ id: "carreira", tema: "Carreira", encontros: 5, numeros: [1, 2, 3, 4, 5] }],
        persona: null,
      },
      resumo: { ...dadosBase().resumo, realizados: 9 },
    });
    const capituloA = montarSlotsCapitulo([jornadaBase("dupla-a")], "jovem");
    // o capítulo B (9 realizados, tema Carreira) não contamina o A.
    expect(capituloA.encontros_realizados).toBe("3");
    expect(capituloA.tema_principal).toBe("Estudos");
    const capituloB = montarSlotsCapitulo([jornadaBase("dupla-b", dadosB)], "jovem");
    expect(capituloB.encontros_realizados).toBe("9");
    expect(capituloB.tema_principal).toBe("Carreira");
  });

  it("os 4 slots da v7 estão na lista de permitidos da validação", async () => {
    const { RETRO_SLOTS_PERMITIDOS } = await import("./retrospectiva-engine-fatos");
    for (const nome of ["encontros_realizados", "horas_de_encontro", "tema_principal", "periodo"]) {
      expect(RETRO_SLOTS_PERMITIDOS).toContain(nome);
    }
  });

  it("interpolação aceita texto com os slots novos resolvidos", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const { interpolarTextoRetro } = await import("./retrospectiva-engine-copy");
    const slots = montarSlotsCapitulo([jornadaBase()], "jovem");
    const resultado = interpolarTextoRetro(
      "Foram {encontros_realizados} encontros, {horas_de_encontro} de conversa {periodo}.",
      slots,
    );
    expect(resultado).toMatchObject({ ok: true });
    if (resultado.ok) {
      expect(resultado.texto).toBe("Foram 3 encontros, 3 horas de conversa em fevereiro de 2026.");
    }
  });
});

describe("fato pausa:retomada (biblioteca v7, gatilho de retorno)", () => {
  const comEventos = (
    eventos: { tipo: string; de: string | null; para: string | null; em: string }[],
    duplaId = "dupla-1",
  ): RetroJornadaFonte => ({ ...jornadaBase(duplaId), eventosDupla: eventos });

  it("pausa seguida de retomada emite o fato com as datas dos dois eventos", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [
        comEventos([
          { tipo: "status", de: "ativa", para: "pausada", em: "2026-04-02T10:00:00Z" },
          { tipo: "status", de: "pausada", para: "ativa", em: "2026-04-30T10:00:00Z" },
        ]),
      ]),
    );
    const fato = Object.values(entrada.fatos).find((f) => f.ref === "pausa:retomada");
    expect(fato).toBeDefined();
    expect(fato!.valores).toMatchObject({
      pausada_em: "2026-04-02T10:00:00Z",
      retomada_em: "2026-04-30T10:00:00Z",
    });
    expect(fato!.elegivel).toBe(true);
  });

  it("FB-1: pausada -> encerrada -> ativa não emite retorno cruzando o encerramento", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [
        comEventos([
          { tipo: "status", de: "ativa", para: "pausada", em: "2026-04-02T10:00:00Z" },
          { tipo: "status", de: "pausada", para: "encerrada", em: "2026-05-10T10:00:00Z" },
          { tipo: "status", de: "encerrada", para: "ativa", em: "2026-06-01T10:00:00Z" },
        ]),
      ]),
    );
    expect(Object.values(entrada.fatos).some((f) => f.ref === "pausa:retomada")).toBe(false);
  });

  it("FB-1: pausa real seguida de encerramento depois da retomada ainda emite o par fechado", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [
        comEventos([
          { tipo: "status", de: "ativa", para: "pausada", em: "2026-04-02T10:00:00Z" },
          { tipo: "status", de: "pausada", para: "ativa", em: "2026-04-30T10:00:00Z" },
          { tipo: "status", de: "ativa", para: "encerrada", em: "2026-07-10T10:00:00Z" },
        ]),
      ]),
    );
    const fato = Object.values(entrada.fatos).find((f) => f.ref === "pausa:retomada");
    expect(fato).toBeDefined();
    expect(fato!.valores).toMatchObject({
      pausada_em: "2026-04-02T10:00:00Z",
      retomada_em: "2026-04-30T10:00:00Z",
    });
  });

  it("FB-1: transição terminal concluida também limpa o ciclo de pausa", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [
        comEventos([
          { tipo: "status", de: "ativa", para: "pausada", em: "2026-04-02T10:00:00Z" },
          { tipo: "status", de: "pausada", para: "concluida", em: "2026-05-10T10:00:00Z" },
          { tipo: "status", de: "concluida", para: "ativa", em: "2026-06-01T10:00:00Z" },
        ]),
      ]),
    );
    expect(Object.values(entrada.fatos).some((f) => f.ref === "pausa:retomada")).toBe(false);
  });

  it("pausa em aberto (sem retomada) não emite", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [
        comEventos([
          { tipo: "status", de: "ativa", para: "pausada", em: "2026-04-02T10:00:00Z" },
        ]),
      ]),
    );
    expect(Object.values(entrada.fatos).some((f) => f.ref === "pausa:retomada")).toBe(false);
  });

  it("retomada sem pausa prévia não emite", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [
        comEventos([
          { tipo: "status", de: null, para: "ativa", em: "2026-02-12T10:00:00Z" },
        ]),
      ]),
    );
    expect(Object.values(entrada.fatos).some((f) => f.ref === "pausa:retomada")).toBe(false);
  });

  it("pausada -> encerrada não é retorno (nunca voltou à ativa)", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [
        comEventos([
          { tipo: "status", de: "ativa", para: "pausada", em: "2026-04-02T10:00:00Z" },
          { tipo: "desfecho", de: "pausada", para: "encerrada", em: "2026-05-10T10:00:00Z" },
        ]),
      ]),
    );
    expect(Object.values(entrada.fatos).some((f) => f.ref === "pausa:retomada")).toBe(false);
  });

  it("eventos fora de ordem no array são lidos pela data, não pela posição", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [
        comEventos([
          { tipo: "status", de: "pausada", para: "ativa", em: "2026-04-30T10:00:00Z" },
          { tipo: "status", de: "ativa", para: "pausada", em: "2026-04-02T10:00:00Z" },
        ]),
      ]),
    );
    expect(Object.values(entrada.fatos).some((f) => f.ref === "pausa:retomada")).toBe(true);
  });

  it("em ciclos repetidos vale o par mais recente", () => {
    const entrada = montarEntradaEdicao(
      entradaBase("jovem", [
        comEventos([
          { tipo: "status", de: "ativa", para: "pausada", em: "2026-03-01T10:00:00Z" },
          { tipo: "status", de: "pausada", para: "ativa", em: "2026-03-15T10:00:00Z" },
          { tipo: "status", de: "ativa", para: "pausada", em: "2026-06-01T10:00:00Z" },
          { tipo: "status", de: "pausada", para: "ativa", em: "2026-06-20T10:00:00Z" },
        ]),
      ]),
    );
    const fato = Object.values(entrada.fatos).find((f) => f.ref === "pausa:retomada");
    expect(fato!.valores.pausada_em).toBe("2026-06-01T10:00:00Z");
    expect(fato!.valores.retomada_em).toBe("2026-06-20T10:00:00Z");
  });

  it("eventos de outra dupla nunca entram no fato do capítulo", () => {
    const semEventos = jornadaBase("dupla-a");
    const comRetorno = comEventos(
      [
        { tipo: "status", de: "ativa", para: "pausada", em: "2026-04-02T10:00:00Z" },
        { tipo: "status", de: "pausada", para: "ativa", em: "2026-04-30T10:00:00Z" },
      ],
      "dupla-b",
    );
    const entrada = montarEntradaEdicao(entradaBase("jovem", [semEventos, comRetorno]));
    const fatosRetorno = Object.values(entrada.fatos).filter((f) => f.ref.startsWith("pausa:retomada"));
    // multi-jornada marca tudo inelegível, mas a REFERÊNCIA é o contrato:
    // o único fato de retorno existente pertence à dupla-b.
    expect(fatosRetorno).toHaveLength(1);
    expect(fatosRetorno[0].dupla_id).toBe("dupla-b");
  });

  it("sem eventos na fonte não emite", () => {
    const entrada = montarEntradaEdicao(entradaBase());
    expect(Object.values(entrada.fatos).some((f) => f.ref === "pausa:retomada")).toBe(false);
  });
});

describe("fato densidade:faixa (D8)", () => {
  const comRealizados = (realizados: number): RetroJornadaFonte =>
    jornadaBase("dupla-1", dadosBase({
      resumo: { ...dadosBase().resumo, realizados },
    }));

  const faixaDe = (realizados: number) => {
    const entrada = montarEntradaEdicao(entradaBase("jovem", [comRealizados(realizados)]));
    return Object.values(entrada.fatos).find((f) => f.ref === "densidade:faixa");
  };

  it("bordas 1, 3, 4, 8, 9 caem na banda certa", () => {
    expect(faixaDe(1)!.valores.faixa).toBe("1-3");
    expect(faixaDe(3)!.valores.faixa).toBe("1-3");
    expect(faixaDe(4)!.valores.faixa).toBe("4-8");
    expect(faixaDe(8)!.valores.faixa).toBe("4-8");
    expect(faixaDe(9)!.valores.faixa).toBe("9+");
    expect(faixaDe(15)!.valores.faixa).toBe("9+");
  });

  it("elegível com realizados > 0 e inelegível com 0, motivo registrado", () => {
    expect(faixaDe(1)!.elegivel).toBe(true);
    const zero = faixaDe(0)!;
    expect(zero).toBeDefined();
    expect(zero.elegivel).toBe(false);
    expect(zero.motivo_exclusao).toBe("sem_encontro_realizado");
    expect(zero.valores.faixa).toBeNull();
  });

  it("carrega a contagem crua junto da banda", () => {
    expect(faixaDe(5)!.valores).toMatchObject({ realizados: 5, faixa: "4-8" });
  });
});

describe("FA-1 — agregação multi-jornada do tema_principal", () => {
  it("mesmo assunto somando de duas jornadas vence no capítulo", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const dadosA = dadosBase({
      conversas: {
        assuntos: [
          { id: "estudos", tema: "Estudos", encontros: 1, numeros: [1] },
          { id: "carreira", tema: "Carreira", encontros: 2, numeros: [2, 3] },
        ],
        persona: null,
      },
    });
    const dadosB = dadosBase({
      conversas: {
        assuntos: [{ id: "estudos", tema: "Estudos", encontros: 2, numeros: [1, 2] }],
        persona: null,
      },
    });
    // separadas: A daria Carreira (2x1), B daria Estudos. No capítulo que
    // soma as duas, Estudos vence 3x2 — a contagem é da soma, não da média.
    const slots = montarSlotsCapitulo(
      [jornadaBase("dupla-a", dadosA), jornadaBase("dupla-b", dadosB)],
      "jovem",
    );
    expect(slots.tema_principal).toBe("Estudos");
  });

  it("empate cruzado entre jornadas deixa a chave ausente", async () => {
    const { montarSlotsCapitulo } = await import("./retrospectiva-engine-fatos");
    const dadosA = dadosBase({
      conversas: {
        assuntos: [{ id: "estudos", tema: "Estudos", encontros: 2, numeros: [1, 2] }],
        persona: null,
      },
    });
    const dadosB = dadosBase({
      conversas: {
        assuntos: [{ id: "carreira", tema: "Carreira", encontros: 2, numeros: [1, 2] }],
        persona: null,
      },
    });
    const slots = montarSlotsCapitulo(
      [jornadaBase("dupla-a", dadosA), jornadaBase("dupla-b", dadosB)],
      "jovem",
    );
    expect(slots.tema_principal).toBeUndefined();
  });
});
