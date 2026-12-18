// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import {
  agruparCenasEmTelas,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import { CenaSentimentosTemas } from "@/components/retrospectiva/cena-sentimentos";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import { montar } from "./dom";

type TelaSentimentos = Extract<TelaAgregada, { tipo: "sentimentos" }>;

function telaComAvancei(avancei: { sim: number; de: number }): TelaSentimentos {
  const telas = agruparCenasEmTelas(obterCenasAgregadasDemo("agregado-jovem"));
  const base = telas.find(
    (t): t is TelaSentimentos =>
      t.tipo === "sentimentos" && t.sentimentos?.avancei != null,
  );
  if (!base?.sentimentos) throw new Error("demo sem cena de sentimentos");
  return {
    ...base,
    totalAvaliacoes: undefined,
    sentimentos: { ...base.sentimentos, avancei },
  };
}

function render(avancei: { sim: number; de: number }) {
  const { alvo: container, desmontar } = montar(
    <CenaSentimentosTemas tela={telaComAvancei(avancei)} parado />,
  );
  const marcas = container.querySelectorAll("[data-marcas] > span");
  const cheias = container.querySelectorAll("[data-marcas] [data-cheia]");
  return { container, marcas, cheias, desmontar };
}

describe("CenaSentimentosTemas, ramo avancei", () => {
  it("parado mostra 6 marcas cheias de 7 e o texto acessível", () => {
    const { container, marcas, cheias, desmontar } = render({ sim: 6, de: 7 });
    expect(marcas).toHaveLength(7);
    expect(cheias).toHaveLength(6);
    expect(container.querySelector(".sr-only")?.textContent).toBe("6 de 7");
    expect(container.textContent).toContain("encontros avaliados terminaram");
    desmontar();
  });

  it("usa o singular quando há um encontro avaliado", () => {
    const { container, marcas, cheias, desmontar } = render({ sim: 1, de: 1 });
    expect(marcas).toHaveLength(1);
    expect(cheias).toHaveLength(1);
    expect(container.querySelector(".sr-only")?.textContent).toBe("1 de 1");
    expect(container.textContent).toContain("encontro avaliado terminou");
    desmontar();
  });

  it("concorda no singular quando só um de vários avançou", () => {
    const { container, desmontar } = render({ sim: 1, de: 5 });
    expect(container.querySelector(".sr-only")?.textContent).toBe("1 de 5");
    expect(container.textContent).toContain("encontros avaliados terminou");
    expect(container.textContent).not.toContain("terminaram");
    desmontar();
  });

  it("diz avaliação no singular quando o total é um", () => {
    const tela = { ...telaComAvancei({ sim: 1, de: 1 }), totalAvaliacoes: 1 };
    const { alvo, desmontar } = montar(<CenaSentimentosTemas tela={tela} parado />);
    expect(alvo.textContent).toContain("avaliação");
    expect(alvo.textContent).not.toContain("avaliações");
    desmontar();
  });

  it("com muitas avaliações vira barra segmentada densa", () => {
    const { container, marcas, cheias, desmontar } = render({ sim: 30, de: 42 });
    expect(marcas).toHaveLength(42);
    expect(cheias).toHaveLength(30);
    const faixa = container.querySelector("[data-marcas]");
    expect(faixa?.hasAttribute("data-denso")).toBe(true);
    expect(faixa?.hasAttribute("data-continuo")).toBe(false);
    expect(container.querySelector(".sr-only")?.textContent).toBe("30 de 42");
    desmontar();
  });

  it("com centenas de avaliações a barra é contínua", () => {
    const { container, marcas, desmontar } = render({ sim: 90, de: 120 });
    expect(marcas).toHaveLength(120);
    expect(
      container.querySelector("[data-marcas]")?.hasAttribute("data-continuo"),
    ).toBe(true);
    desmontar();
  });

  it("mostra o rótulo legível quando o tema vem como chave técnica", () => {
    const base = telaComAvancei({ sim: 1, de: 1 });
    const tela: TelaSentimentos = {
      ...base,
      totalAvaliacoes: undefined,
      sentimentos: {
        ...base.sentimentos!,
        media: null,
        trajetoria: null,
        sentimentoTop: null,
        pctAvanceiSim: null,
        avancei: null,
        temasTop: ["pdm"],
      },
    };
    const { alvo, desmontar } = montar(
      <CenaSentimentosTemas tela={tela} parado />,
    );
    expect(alvo.textContent).toContain("Projeto de vida (PDM)");
    expect(alvo.textContent).not.toContain("pdm");
    desmontar();
  });
});
