import { describe, expect, it } from "vitest";
import {
  derivarCreditosAdulto,
  estadoKitCompletoAdulto,
  estadoKitPadraoAdulto,
  totalPontos,
} from "@/lib/campanha";
import { JANELA, habito } from "./helpers";

function pontosAdulto(input: Parameters<typeof derivarCreditosAdulto>[0]): number {
  return totalPontos(derivarCreditosAdulto(input));
}

const baseOk = { acessoOnboarding: true, termoAssinado: true, perfilCompleto: true };

function habitos(qtd: number) {
  const dias = ["2026-12-01", "2026-12-02", "2026-12-08", "2026-12-09"];
  return dias.slice(0, qtd).map((dia, i) => habito(`h${i + 1}`, "d1", dia));
}

describe("SC-003 · seis personas do advisor", () => {
  it("nunca entrou, dupla com estoque 12: 140 de 170 e dois kits pelos requisitos", () => {
    const estoque = { s0: 12, resolvidosAtual: 12, maiorResolvidos: 12 };
    const pontos = pontosAdulto({
      trilha: "mentor_com_dupla",
      base: baseOk,
      estoque,
      eventosHabito: habitos(1),
      papel: { feedbackEnviado: true },
      janela: JANELA,
    });
    expect(pontos).toBe(140);
    expect(estadoKitPadraoAdulto(baseOk).completo).toBe(true);
    expect(
      estadoKitCompletoAdulto({
        trilha: "mentor_com_dupla",
        base: baseOk,
        estoque,
        temDividaAtual: false,
      }).completo
    ).toBe(true);
  });

  it("ativo, sem pendências: 170 de 170 e requisitos já cumpridos", () => {
    const estoque = { s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 };
    expect(
      pontosAdulto({
        trilha: "mentor_com_dupla",
        base: baseOk,
        estoque,
        eventosHabito: habitos(4),
        papel: { feedbackEnviado: true },
        janela: JANELA,
      })
    ).toBe(170);
  });

  it("duas pendências, termo ok e perfil incompleto no D0: 150 de 170", () => {
    const estoque = { s0: 2, resolvidosAtual: 2, maiorResolvidos: 2 };
    expect(
      pontosAdulto({
        trilha: "mentor_com_dupla",
        base: baseOk,
        estoque,
        eventosHabito: habitos(2),
        papel: { feedbackEnviado: true },
        janela: JANELA,
      })
    ).toBe(150);
  });

  it("dez pendências com dois registros individuais e regularização do restante: 140 de 170", () => {
    expect(
      pontosAdulto({
        trilha: "mentor_com_dupla",
        base: baseOk,
        estoque: { s0: 10, resolvidosAtual: 10, maiorResolvidos: 10 },
        eventosHabito: habitos(1),
        papel: { feedbackEnviado: true },
        janela: JANELA,
      })
    ).toBe(140);
  });

  it("especialista já onboardado: 90 de 90 com grade e feedback", () => {
    expect(
      pontosAdulto({
        trilha: "especialista",
        base: baseOk,
        papel: { gradeEspecialistaPreenchida: true, feedbackEnviado: true },
        janela: JANELA,
      })
    ).toBe(90);
  });

  it("mentor sem dupla que nunca entrou: 85 de 85; completo só por exceção", () => {
    expect(
      pontosAdulto({
        trilha: "mentor_sem_dupla",
        base: baseOk,
        papel: { disponibilidadePreenchida: true, feedbackEnviado: true },
        janela: JANELA,
      })
    ).toBe(85);
    expect(
      estadoKitCompletoAdulto({ trilha: "mentor_sem_dupla", base: baseOk }).completo
    ).toBe(false);
  });

  it("marcos intermediários reproduzem o caminho das personas de S0=2 e S0=10", () => {
    expect(
      totalPontos(
        derivarCreditosAdulto({
          trilha: "mentor_com_dupla",
          base: baseOk,
          estoque: { s0: 2, resolvidosAtual: 1, maiorResolvidos: 1 },
          janela: JANELA,
        })
      )
    ).toBe(90);
    expect(
      totalPontos(
        derivarCreditosAdulto({
          trilha: "mentor_com_dupla",
          base: baseOk,
          estoque: { s0: 10, resolvidosAtual: 2, maiorResolvidos: 2 },
          janela: JANELA,
        })
      )
    ).toBe(70);
  });
});
