// @vitest-environment jsdom
import { act } from "react";
import { motionValue } from "motion/react";
import { describe, expect, it } from "vitest";
import { cronogramaFolhas } from "@/components/retrospectiva/calendario-dados";
import {
  NumeroVivo,
  passoDaContagem,
} from "@/components/retrospectiva/numero-vivo";
import { TempoDaCena } from "@/components/retrospectiva/use-batida";
import {
  Ingressos,
  paginasDeIngressos,
} from "@/components/retrospectiva/ingressos";
import { clicar, montar } from "./dom";

describe("Revelação dos encontros", () => {
  it("mostra todos os números após a entrada e termina junto com as folhas", () => {
    const { duracaoMs } = cronogramaFolhas(9);
    const fim = 600 + duracaoMs;
    const passo = (ms: number) => passoDaContagem(ms, 14, duracaoMs);
    expect(passo(600)).toEqual({ atual: 0, giro: 0, posicao: 0 });
    const vistos = new Set<number>();
    for (let ms = 0; ms < fim + 100; ms += 33) vistos.add(passo(ms).atual);
    expect([...vistos]).toEqual(Array.from({ length: 15 }, (_, i) => i));
    expect(passo(fim - 1200).atual).toBeLessThan(13);
    expect(passo(fim)).toEqual({ atual: 14, giro: 0, posicao: 14 });
  });
  it("a curva da contagem é contínua, monótona, sem platô e pousa no alvo", () => {
    const D = 2600;
    let anterior = passoDaContagem(600, 14, D).posicao;
    let maior = 0;
    for (let ms = 601; ms <= 600 + D + 50; ms++) {
      const p = passoDaContagem(ms, 14, D).posicao;
      // Sem platô: avança em todo milissegundo, exceto o resto do pouso.
      if (ms < 600 + D - 3) expect(p).toBeGreaterThan(anterior);
      expect(p).toBeGreaterThanOrEqual(anterior);
      maior = Math.max(maior, p - anterior);
      anterior = p;
    }
    // Nenhum salto: no pico a posição anda menos de 0,02 por ms (14 em 2,6 s).
    expect(maior).toBeLessThan(0.012);
    expect(anterior).toBe(14);
    expect(passoDaContagem(600 + D / 2, 14, D)).toMatchObject({ posicao: expect.any(Number) });
    const { atual, giro, posicao } = passoDaContagem(1900, 14, D);
    expect(atual + giro).toBeCloseTo(posicao, 10);
  });
  it("gira o rolo no tempo da cena e entrega o valor final sem animação", () => {
    const tempo = motionValue(9000);
    const montarNumero = (parado: boolean) => (
      <TempoDaCena.Provider value={tempo}>
        <NumeroVivo valor={14} parado={parado} />
      </TempoDaCena.Provider>
    );
    const tela = montar(montarNumero(false));
    try {
      const visor = tela.alvo.querySelector("[data-numero]")!;
      expect(visor.getAttribute("data-exibindo")).toBe("0");
      for (let i = 1; i <= 86; i++) tempo.set(9000 + i * 16);
      expect(Number(visor.getAttribute("data-exibindo"))).toBeGreaterThan(1);
      expect(visor.querySelectorAll("[data-rolo]")).toHaveLength(2);
      tempo.set(13000);
      expect(visor.getAttribute("data-exibindo")).toBe("14");
      tela.atualizar(montarNumero(true));
      expect(visor.textContent).toBe("14");
      expect(visor.querySelector("[data-rolo]")).toBeNull();
    } finally {
      tela.desmontar();
    }
  });
  it("preserva a ordem dos temas e permite voltar sem trocar de story", () => {
    const temas = [
      "Plano de estudos",
      "Entrevista",
      "Portfólio",
      "Trabalho",
      "Currículo",
      "Projetos pessoais",
      "Carreira",
    ];
    expect(paginasDeIngressos(temas).flat()).toEqual(temas);
    const tela = montar(<Ingressos temas={temas} sessao={false} parado />);
    try {
      expect(tela.alvo.textContent).toContain(temas[0]);
      act(() =>
        clicar(tela.alvo.querySelector('[aria-label="Próximos assuntos"]')!),
      );
      expect(tela.alvo.textContent).toContain(temas.at(-1));
      act(() =>
        clicar(tela.alvo.querySelector('[aria-label="Assuntos anteriores"]')!),
      );
      expect(tela.alvo.textContent).toContain(temas[0]);
      expect(tela.alvo.querySelector("[data-scroll-local]")).toBeNull();
    } finally {
      tela.desmontar();
    }
  });
});
