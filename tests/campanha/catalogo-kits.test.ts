import { describe, expect, it } from "vitest";
import {
  COPY_PONTOS,
  acoesDaTrilha,
  derivarCreditosAdulto,
  derivarCreditosJovem,
  calcularProgressoKitCompletoJovem,
  estadoKitCompletoAdulto,
  estadoKitCompletoJovem,
  estadoKitPadraoAdulto,
  estadoKitPadraoJovem,
  tetoDaTrilha,
  textoEstadoConsolidacao,
  textoProgressoPontos,
  totalPontos,
  unirDerivadoLedger,
} from "@/lib/campanha";
import { JANELA, habito } from "./helpers";

const baseCompleta = {
  acessoOnboarding: true,
  termoAssinado: true,
  perfilCompleto: true,
};

describe("catálogo e tetos calculados", () => {
  it("calcula os tetos por trilha sem digitá-los no catálogo", () => {
    expect(tetoDaTrilha("mentor_com_dupla")).toBe(170);
    expect(tetoDaTrilha("mentor_sem_dupla")).toBe(85);
    expect(tetoDaTrilha("especialista")).toBe(90);
    expect(tetoDaTrilha("hibrido_com_dupla")).toBe(190);
    expect(tetoDaTrilha("jovem", { temEncontroAvaliavel: true })).toBe(70);
    expect(tetoDaTrilha("jovem", { temEncontroAvaliavel: false })).toBe(60);
  });

  it("sem encontro avaliável, a participação sai do denominador do jovem", () => {
    const acoes = acoesDaTrilha("jovem", { temEncontroAvaliavel: false });
    expect(acoes.map((acao) => acao.chave)).not.toContain("jovem:avaliacao_encontro");
    expect(acoesDaTrilha("jovem", { temEncontroAvaliavel: true }).map((acao) => acao.chave))
      .toContain("jovem:avaliacao_encontro");
  });

  it("mostra progresso como X de Y e explica que pontos não destravam kit", () => {
    expect(textoProgressoPontos(95, 170)).toBe("95 de 170 pts");
    expect(COPY_PONTOS.comoCalculamos).toBe(
      "Os kits são desbloqueados pelos passos abaixo. Os pontos mostram sua jornada."
    );
    expect(COPY_PONTOS.semBeneficioMaterial).toBe("Os pontos não mudam seu kit nem dão vantagens extras.");
  });
});

describe("kits binários", () => {
  it("pontos altos sem termo não destravam kit e o texto diz o requisito que falta", () => {
    const base = { acessoOnboarding: true, termoAssinado: false, perfilCompleto: true };
    const dias = ["2026-12-01", "2026-12-02", "2026-12-08", "2026-12-09"];
    const eventos = dias.map((dia, n) => habito(`e${n + 1}`, "d1", dia));
    const derivados = derivarCreditosAdulto({
      trilha: "mentor_com_dupla",
      base,
      estoque: { s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 },
      eventosHabito: eventos,
      papel: { feedbackEnviado: true },
      janela: JANELA,
    });
    expect(totalPontos(derivados)).toBe(140);
    const padrao = estadoKitPadraoAdulto(base);
    const completo = estadoKitCompletoAdulto({
      trilha: "mentor_com_dupla",
      base,
      estoque: { s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 },
      temDividaAtual: false,
    });
    expect(padrao.completo).toBe(false);
    expect(completo.completo).toBe(false);
    expect(completo.textoAcessivel).toBe("Falta 1 passo: assinar o termo");
  });

  it("mentor sem dupla só completa por exceção auditada", () => {
    const semExcecao = estadoKitCompletoAdulto({
      trilha: "mentor_sem_dupla",
      base: baseCompleta,
    });
    expect(semExcecao.completo).toBe(false);
    expect(semExcecao.proximoPasso).toBe("receber exceção auditada da coordenação");
    const comExcecao = estadoKitCompletoAdulto({
      trilha: "mentor_sem_dupla",
      base: baseCompleta,
      excecaoConcedida: true,
    });
    expect(comExcecao.completo).toBe(true);
    expect(comExcecao.via).toBe("excecao");
  });

  it("especialista exige base e grade; híbrido usa o estoque da dupla como portão", () => {
    expect(
      estadoKitCompletoAdulto({
        trilha: "especialista",
        base: baseCompleta,
        gradeEspecialistaPreenchida: true,
      }).completo
    ).toBe(true);
    expect(
      estadoKitCompletoAdulto({
        trilha: "hibrido_com_dupla",
        base: baseCompleta,
        estoque: { s0: 2, resolvidosAtual: 2, maiorResolvidos: 2 },
        temDividaAtual: false,
        gradeEspecialistaPreenchida: false,
      }).completo
    ).toBe(true);
  });
});

describe("união derivado ∪ ledger", () => {
  it("marca derivado ainda não gravado como a consolidar e não duplica chave", () => {
    const derivados = [
      { chave: "base:termo", pontos: 30, origem: "derivado" as const },
      { chave: "base:perfil", pontos: 15, origem: "derivado" as const },
    ];
    const ledger = [{ chave: "base:termo", pontos: 30, origem: "derivado" as const }];
    const uniao = unirDerivadoLedger(derivados, ledger);
    expect(uniao.total).toBe(45);
    expect(uniao.totalAConsolidar).toBe(15);
    expect(uniao.creditos.find((c) => c.chave === "base:termo")?.fonte).toBe("ledger");
    expect(textoEstadoConsolidacao("a_consolidar")).toBe("em confirmação");
  });
});

describe("trilha do jovem", () => {
  const fatos = {
    onboardingConcluido: true,
    disponibilidadePreenchida: true,
    termoProprioAssinado: true,
    existeEncontroAvaliavel: true,
    avaliacaoEnviada: true,
    feedbackEnviado: true,
  };
  const encontros = (realizados: number[], regularizados: number[]) => ({
    numerosRealizados: realizados,
    numerosRegularizados: regularizados,
  });

  it("avaliação pontua envio quando existe encontro avaliável", () => {
    expect(totalPontos(derivarCreditosJovem(fatos))).toBe(70);
    expect(totalPontos(derivarCreditosJovem({ ...fatos, avaliacaoEnviada: false }))).toBe(60);
    expect(
      totalPontos(
        derivarCreditosJovem({ ...fatos, existeEncontroAvaliavel: false, avaliacaoEnviada: true })
      )
    ).toBe(60);
  });

  it("kit padrão usa nível padrao e autorização pendente bloqueia só a liberação física", () => {
    const sem = derivarCreditosJovem({ ...fatos, autorizacaoResponsavelPendente: true });
    const com = derivarCreditosJovem({ ...fatos, autorizacaoResponsavelPendente: false });
    expect(sem).toEqual(com);

    const kitSem = estadoKitPadraoJovem({ ...fatos, autorizacaoResponsavelPendente: true });
    const kitCom = estadoKitPadraoJovem({ ...fatos, autorizacaoResponsavelPendente: false });
    expect(kitSem.nivel).toBe("padrao");
    expect(kitSem.completo).toBe(true);
    expect(kitSem.cumpridos).toBe(3);
    expect(kitSem.total).toBe(3);
    expect(kitSem.requisitos.map((r) => r.chave)).not.toContain("jovem:autorizacao_responsavel");
    expect(kitCom).toEqual(kitSem);
  });

  it("12 regularizados + 4 reais fecha o kit completo pela regra 16/12", () => {
    const progresso = calcularProgressoKitCompletoJovem(
      encontros([1, 2, 3, 4], [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
    );
    expect(progresso).toMatchObject({
      realizados: 4,
      regularizadosElegiveis: 12,
      regularizadosConsiderados: 12,
      totalQuitados: 16,
      completo: true,
      texto: "16 de 16 encontros",
    });
    const kit = estadoKitCompletoJovem({ fatos, encontros: encontros([1, 2, 3, 4], [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]) });
    expect(kit.nivel).toBe("completo");
    expect(kit.completo).toBe(true);
  });

  it("13 regularizados + 3 reais fica incompleto porque só 12 regularizados contam", () => {
    const encontros1313 = encontros(
      [1, 2, 3],
      [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
    );
    const progresso = calcularProgressoKitCompletoJovem(encontros1313);
    expect(progresso).toMatchObject({
      realizados: 3,
      regularizadosElegiveis: 13,
      regularizadosConsiderados: 12,
      totalQuitados: 15,
      completo: false,
      texto: "15 de 16 encontros",
    });
    const kit = estadoKitCompletoJovem({ fatos, encontros: encontros1313 });
    expect(kit.completo).toBe(false);
    expect(kit.requisitos.find((r) => r.chave === "jovem:encontros_16_12")).toMatchObject({
      cumprido: false,
      detalhe: "15 de 16 encontros",
    });
  });

  it("número regularizado depois realizado conta uma única vez como real", () => {
    const progresso = calcularProgressoKitCompletoJovem(
      encontros([1, 2, 3, 4], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    );
    expect(progresso).toMatchObject({
      realizados: 4,
      regularizadosElegiveis: 8,
      regularizadosConsiderados: 8,
      totalQuitados: 12,
      completo: false,
      texto: "12 de 16 encontros",
    });
  });

  it("autorização pendente não altera kit completo quando 3 passos e 16/12 estão cumpridos", () => {
    const kit = estadoKitCompletoJovem({
      fatos: { ...fatos, autorizacaoResponsavelPendente: true },
      encontros: encontros([1, 2, 3, 4], [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]),
    });
    expect(kit.completo).toBe(true);
    expect(kit.cumpridos).toBe(4);
    expect(kit.total).toBe(4);
    expect(kit.requisitos.map((r) => r.chave)).not.toContain("jovem:autorizacao_responsavel");
    expect(kit.requisitos.find((r) => r.chave === "jovem:encontros_16_12")?.cumprido).toBe(true);
  });
});

describe("correções da revisão independente", () => {
  it("exceção auditada não dispensa base obrigatória", () => {
    const kit = estadoKitCompletoAdulto({
      trilha: "mentor_sem_dupla",
      base: { acessoOnboarding: true, termoAssinado: false, perfilCompleto: true },
      excecaoConcedida: true,
    });
    expect(kit.completo).toBe(false);
    expect(kit.textoAcessivel).toBe("Falta 1 passo: assinar o termo");
  });

  it("exceção de justiça cumpre o requisito operacional, mas nunca a base", () => {
    const entrada = {
      trilha: "mentor_com_dupla" as const,
      estoque: { s0: 2, resolvidosAtual: 0, maiorResolvidos: 0 },
      temDividaAtual: false,
      excecaoConcedida: true,
    };
    const operacionalCoberto = estadoKitCompletoAdulto({ ...entrada, base: baseCompleta });
    expect(operacionalCoberto.completo).toBe(true);
    expect(operacionalCoberto.via).toBe("excecao");

    const semTermo = estadoKitCompletoAdulto({
      ...entrada,
      base: { acessoOnboarding: true, termoAssinado: false, perfilCompleto: true },
    });
    expect(semTermo.completo).toBe(false);
    expect(semTermo.textoAcessivel).toBe("Falta 1 passo: assinar o termo");

    const comDividaAtual = estadoKitCompletoAdulto({
      ...entrada,
      base: baseCompleta,
      temDividaAtual: true,
    });
    expect(comDividaAtual.completo).toBe(false);
    expect(
      comDividaAtual.requisitos.find((r) => r.chave === "divida:sem_divida_atual")?.cumprido
    ).toBe(false);
  });

  it("S0=0 com dívida pós-D0 não completa kit", () => {
    const kit = estadoKitCompletoAdulto({
      trilha: "mentor_com_dupla",
      base: baseCompleta,
      estoque: { s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 },
      temDividaAtual: true,
    });
    expect(kit.completo).toBe(false);
    expect(kit.requisitos.find((r) => r.chave === "divida:sem_divida_atual")?.cumprido).toBe(false);
  });

  it("S0 totalmente resolvido com dívida nova não completa kit", () => {
    const kit = estadoKitCompletoAdulto({
      trilha: "mentor_com_dupla",
      base: baseCompleta,
      estoque: { s0: 3, resolvidosAtual: 3, maiorResolvidos: 3 },
      temDividaAtual: true,
    });
    expect(kit.completo).toBe(false);
  });

  it("sem dívida nova e estoque zerado o kit completa pela regra", () => {
    const kit = estadoKitCompletoAdulto({
      trilha: "mentor_com_dupla",
      base: baseCompleta,
      estoque: { s0: 3, resolvidosAtual: 3, maiorResolvidos: 3 },
      temDividaAtual: false,
    });
    expect(kit.completo).toBe(true);
    expect(kit.via).toBe("regra");
  });
});
