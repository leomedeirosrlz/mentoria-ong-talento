import { describe, expect, it } from "vitest";

import type { DadosRetrospectiva } from "./retrospectiva";
import {
  classificarOmissaoRetro,
  fallbackCenaRetro,
  interpolarTextoRetro,
  parseEnvelopeRetro,
  processarCopyRetrospectiva,
  validarCenaRetro,
  type RetroCenaGerada,
} from "./retrospectiva-engine-copy";
import {
  montarEntradaEdicao,
  type RetroEntradaEdicao,
} from "./retrospectiva-engine-fatos";

const GERADO = "2026-12-09T12:00:00.000Z";

function dadosBase(): DadosRetrospectiva {
  return {
    inicioTurma: "2026-02-10",
    conversas: {
      assuntos: [
        { id: "estudos", tema: "Estudos", encontros: 2, numeros: [1, 2] },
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
      avaliacaoJovem: null,
    },
    encontros: [
      {
        numero: 1,
        data: "2026-02-12",
        tema: "Projeto de vida e escola",
        avaliacao: null,
        trechos: [],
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
  };
}

function entradaBase(): RetroEntradaEdicao {
  return montarEntradaEdicao({
    profileId: "profile-jovem",
    leitor: { profile_id: "profile-jovem", papel: "jovem" },
    geradoEm: GERADO,
    jornadas: [
      {
        duplaId: "dupla-1",
        dados: dadosBase(),
        turma: "Turma 2026",
        visao: "Quero estudar e abrir caminhos para minha família.",
        minutosEmDupla: 180,
        atividade: {
          visitas: ["2026-02-12", "2026-02-19", "2026-02-26"],
          materiais: 4,
          mensagensLiza: 7,
        },
      },
    ],
  });
}

function envelope(cenas: Partial<RetroCenaGerada>[]): string {
  return JSON.stringify({ cenas });
}

function cena(overrides: Partial<RetroCenaGerada>): RetroCenaGerada {
  return {
    cena_id: "intervalo",
    texto: "A contagem de encontros realizados é 3 de 16.",
    fato_origem: "encontros:contagem",
    confianca: "alta",
    ...overrides,
  };
}

describe("parseEnvelopeRetro", () => {
  it("aceita o envelope exato do contrato", () => {
    const parse = parseEnvelopeRetro(envelope([cena({})]));
    expect(parse).toEqual({
      ok: true,
      cenas: [cena({})],
    });
  });

  it("rejeita JSON inválido e resposta truncada", () => {
    expect(parseEnvelopeRetro("não é json").ok).toBe(false);
    const truncado = parseEnvelopeRetro('{"cenas":[{"cena_id":"abertura"');
    expect(truncado).toMatchObject({ ok: false, motivo: "json_invalido" });
  });

  it("rejeita campo extra, cena duplicada e confiança fora do vocabulário", () => {
    expect(parseEnvelopeRetro(JSON.stringify({ cenas: [], extra: true })).ok).toBe(false);
    expect(
      parseEnvelopeRetro(envelope([cena({}), cena({})])).ok,
    ).toBe(false);
    expect(
      parseEnvelopeRetro(envelope([cena({ confianca: "certeza" as never })])).ok,
    ).toBe(false);
  });
});

describe("validarCenaRetro", () => {
  it("aceita copy factual e interpola placeholders localmente", () => {
    const validacao = validarCenaRetro(
      cena({
        texto: "{primeiro_nome} teve {encontros_realizados} encontros realizados.",
      }),
      entradaBase(),
    );
    expect(validacao).toEqual({
      ok: true,
      cena: expect.objectContaining({
        texto: "Ana teve 3 encontros realizados.",
      }),
    });
  });

  it("permite nome, tema e combinado ancorados; título de meta não vale pela contagem", () => {
    const entrada = entradaBase();
    expect(
      validarCenaRetro(
        cena({
          cena_id: "primeira_conversa",
          texto: "O primeiro tema foi Projeto de vida e escola.",
          fato_origem: "encontro:primeiro",
        }),
        entrada,
      ).ok,
    ).toBe(true);
    expect(
      validarCenaRetro(
        cena({
          cena_id: "combinados",
          texto: "O combinado Ler um capítulo por semana aparece como feito.",
          fato_origem: "combinado:1",
        }),
        entrada,
      ).ok,
    ).toBe(true);
    expect(
      validarCenaRetro(
        cena({
          cena_id: "liza",
          texto: "A meta Terminar o curso de inglês consta como atingida.",
          fato_origem: "pdm:contagem",
        }),
        entrada,
      ).ok,
    ).toBe(false); // título de meta não está na contagem agregada: precisa ancorar em pdm:<n>
  });

  it("rejeita cena sem fato de origem válido", () => {
    expect(
      validarCenaRetro(
        cena({ fato_origem: "encontro:inexistente" }),
        entradaBase(),
      ),
    ).toMatchObject({ ok: false, motivo: "fato_inexistente" });
  });

  it("rejeita número inventado e data inventada", () => {
    expect(
      validarCenaRetro(cena({ texto: "Foram 4 encontros." }), entradaBase()),
    ).toMatchObject({ ok: false, motivo: "numero_inventado" });
    expect(
      validarCenaRetro(cena({ texto: "Foram 20 encontros." }), entradaBase()),
    ).toMatchObject({ ok: false, motivo: "numero_inventado" });

    expect(
      validarCenaRetro(
        cena({
          cena_id: "primeira_conversa",
          texto: "O primeiro encontro foi em 12 de março de 2026.",
          fato_origem: "encontro:primeiro",
        }),
        entradaBase(),
      ),
    ).toMatchObject({ ok: false, motivo: "data_inventada" });
  });

  it("rejeita texto editorial sem âncora no fato e texto fora de pt-BR", () => {
    expect(
      validarCenaRetro(
        cena({ texto: "O céu ficou azul durante a jornada." }),
        entradaBase(),
      ),
    ).toMatchObject({ ok: false, motivo: "texto_sem_ancora" });
    expect(
      validarCenaRetro(
        cena({ texto: "You had 3 meetings and always showed up." }),
        entradaBase(),
      ),
    ).toMatchObject({ ok: false, motivo: "forma_invalida" });
  });

  it("rejeita causalidade, sentimento e evolução inventados", () => {
    expect(
      validarCenaRetro(
        cena({ texto: "Você amadureceu porque se esforçou." }),
        entradaBase(),
      ),
    ).toMatchObject({ ok: false, motivo: "inferencia_vedada" });
    expect(
      validarCenaRetro(
        cena({ texto: "Sua confiança cresceu e você ficou feliz." }),
        entradaBase(),
      ),
    ).toMatchObject({ ok: false, motivo: "inferencia_vedada" });
  });

  it("rejeita sempre/nunca sem fato que represente ausência absoluta", () => {
    expect(
      validarCenaRetro(cena({ texto: "Você sempre participou." }), entradaBase()),
    ).toMatchObject({ ok: false, motivo: "inferencia_vedada" });
    expect(
      validarCenaRetro(cena({ texto: "Você nunca faltou." }), entradaBase()),
    ).toMatchObject({ ok: false, motivo: "inferencia_vedada" });
  });

  it("rejeita placeholder não autorizado, ausente ou inválido", () => {
    const entrada = entradaBase();
    expect(
      validarCenaRetro(
        cena({ texto: "{nome_completo} teve 3 encontros." }),
        entrada,
      ),
    ).toMatchObject({ ok: false, motivo: "placeholder_invalido" });

    const semNome = structuredClone(entrada);
    delete semNome.slots_locais.primeiro_nome;
    expect(
      validarCenaRetro(
        cena({ texto: "{primeiro_nome} teve 3 encontros." }),
        semNome,
      ),
    ).toMatchObject({ ok: false, motivo: "slot_ausente" });

    expect(
      interpolarTextoRetro(
        "{tema_primeiro}",
        { tema_primeiro: `${"x".repeat(91)}` },
      ),
    ).toMatchObject({ ok: false, motivo: "slot_invalido" });
  });

  it("rejeita confiança baixa e confiança acima do teto editorial", () => {
    expect(
      validarCenaRetro(cena({ confianca: "baixa" }), entradaBase()),
    ).toMatchObject({ ok: false, motivo: "confianca_baixa" });

    expect(
      validarCenaRetro(
        cena({
          cena_id: "perfil",
          texto: "O perfil das conversas ficou como Caça-porquês.",
          fato_origem: "persona:estudos",
          confianca: "alta",
        }),
        entradaBase(),
      ),
    ).toMatchObject({ ok: false, motivo: "confianca_acima_do_teto" });
  });

  it("rejeita forma inválida: markdown, emoji, URL, aspas e travessão", () => {
    const textos = [
      "**3 encontros**",
      "3 encontros 🎉",
      "Veja em exemplo.com",
      'Ela disse "oi".',
      "3 encontros — depois outro.",
    ];
    for (const texto of textos) {
      expect(validarCenaRetro(cena({ texto }), entradaBase())).toMatchObject({
        ok: false,
        motivo: "forma_invalida",
      });
    }
  });

  it("rejeita vazamento de registro interno e valor local sem âncora", () => {
    const entrada = entradaBase();
    expect(
      validarCenaRetro(
        cena({
          texto: "O registro interno marcou pedido de apoio neste período.",
        }),
        entrada,
      ),
    ).toMatchObject({ ok: false, motivo: "vazamento_interno" });

    const interno = "observação muito específica sobre a família da jovem";
    expect(
      validarCenaRetro(
        cena({ texto: "Observação muito específica sobre a família da jovem." }),
        entrada,
        { textosInternos: [interno] },
      ),
    ).toMatchObject({ ok: false, motivo: "vazamento_interno" });

    expect(
      validarCenaRetro(
        cena({
          cena_id: "combinados",
          texto: "O combinado Terminar o curso de inglês aparece como feito.",
          fato_origem: "combinado:1",
        }),
        entrada,
      ),
    ).toMatchObject({ ok: false, motivo: "texto_sem_ancora" });
  });
});

describe("fallback e processamento", () => {
  it("marca resposta vazia como parcial mesmo quando há fallback", () => {
    const resultado = processarCopyRetrospectiva(
      envelope([]),
      entradaBase(),
      { cenaIds: ["intervalo"] },
    );
    expect(resultado.status).toBe("parcial");
    expect(resultado.erros[0]).toMatchObject({ motivo: "resposta_vazia" });
    expect(resultado.cenas[0]).toMatchObject({ origem: "fallback" });
  });

  it("usa fallback determinístico quando a resposta é truncada", () => {
    const resultado = processarCopyRetrospectiva(
      '{"cenas":[{"cena_id":"intervalo"',
      entradaBase(),
      { cenaIds: ["intervalo"] },
    );
    expect(resultado.status).toBe("parcial");
    expect(resultado.erros[0]).toMatchObject({ motivo: "json_invalido" });
    expect(resultado.cenas).toEqual([
      expect.objectContaining({
        cena_id: "intervalo",
        origem: "fallback",
        texto: "A contagem de encontros realizados é 3 de 16.",
      }),
    ]);
  });

  it("descarta cena inválida do modelo e prefere fallback a inventar fato", () => {
    const resultado = processarCopyRetrospectiva(
      envelope([cena({ texto: "Foram 4 encontros." })]),
      entradaBase(),
      { cenaIds: ["intervalo"] },
    );
    expect(resultado.status).toBe("parcial");
    expect(resultado.erros[0]).toMatchObject({
      cena_id: "intervalo",
      motivo: "numero_inventado",
    });
    expect(resultado.cenas[0]).toMatchObject({ origem: "fallback" });
  });

  it("classifica cena sem fato e roda sem par confiável", () => {
    const entrada = entradaBase();
    for (const [chave, fato] of Object.entries(entrada.fatos)) {
      if (
        fato.ref === "encontros:contagem" ||
        fato.ref === "encontro:primeiro" ||
        fato.ref === "edicao:periodo"
      ) {
        delete entrada.fatos[chave];
      }
    }

    const semFato = processarCopyRetrospectiva(
      envelope([]),
      entrada,
      { cenaIds: ["intervalo", "roda"] },
    );
    expect(semFato.omissoes).toEqual([
      { cena_id: "intervalo", motivo: "sem_fato_elegivel" },
      { cena_id: "roda", motivo: "roda_sem_par_confiavel" },
    ]);
  });

  it("classifica retenção insuficiente quando a sequência não sustenta afirmação", () => {
    const entrada = entradaBase();
    for (const fato of Object.values(entrada.fatos)) {
      if (fato.ref === "liza:mensagens") fato.elegivel = false;
      if (fato.ref === "atividade:semanas") {
        fato.elegivel = false;
        fato.motivo_exclusao = "retencao_insuficiente";
      }
      if (fato.ref === "atividade:materiais") fato.elegivel = false;
      if (fato.ref === "pdm:contagem") fato.elegivel = false;
    }
    expect(classificarOmissaoRetro("liza", entrada)).toEqual({
      cena_id: "liza",
      motivo: "retencao_insuficiente",
    });
  });

  it("fallback de roda usa somente placeholders interpoláveis", () => {
    const entrada = entradaBase();
    entrada.fatos["roda:area_1"] = {
      ref: "roda:area_1",
      tipo: "roda_delta",
      dupla_id: "dupla-1",
      papel_leitura: "jovem",
      valores: {
        area: "area_1",
        rotulo: "Escola / universidade",
        de: 5,
        para: 8,
        delta: 3,
      },
      elegivel: true,
    };
    entrada.slots_locais.area_roda = "Escola / universidade";
    entrada.slots_locais.roda_inicial = "5";
    entrada.slots_locais.roda_formal = "8";

    const fallback = fallbackCenaRetro("roda", entrada);
    expect(fallback).toMatchObject({
      cena_id: "roda",
      fato_origem: "roda:area_1",
    });
    const validacao = validarCenaRetro(fallback!, entrada);
    expect(validacao).toEqual({
      ok: true,
      cena: expect.objectContaining({
        texto: "De 5 para 8 em Escola / universidade.",
      }),
    });

    expect(
      validarCenaRetro(
        {
          cena_id: "roda",
          texto:
            "De {roda_inicial} para {roda_formal} em {area_roda}. Uma mudança que apareceu nas suas duas marcações.",
          fato_origem: "roda:area_1",
          confianca: "alta",
        },
        entrada,
      ).ok,
    ).toBe(true);
  });
});
