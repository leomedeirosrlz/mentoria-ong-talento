// @vitest-environment jsdom

import { act } from "react";
import { useMotionValue } from "motion/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CenaRodaVida,
  mancheteDaRoda,
} from "@/components/retrospectiva/cena-roda-vida";
import { obterDadosRetroDemo } from "@/components/retrospectiva/fixtures-demo";
import { useReproduzirCena } from "@/components/retrospectiva/relogio-da-edicao";
import { TempoDaCena } from "@/components/retrospectiva/use-batida";
import type { AreaRodaStory } from "@/lib/retrospectiva-stories";
import { clicar, montar } from "./dom";

let desmontar: (() => void) | undefined;

afterEach(() => {
  desmontar?.();
  desmontar = undefined;
  vi.useRealTimers();
});

function montarCena(el: React.ReactElement) {
  const montado = montar(el);
  desmontar = montado.desmontar;
  return montado.alvo;
}

function botaoSeletor(alvo: ParentNode, rotulo: string) {
  const grupo = alvo.querySelector(
    '[role="group"][aria-label="Avaliação exibida"]',
  );
  if (!grupo) throw new Error("seletor de avaliação não encontrado");
  const btn = Array.from(grupo.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === rotulo,
  );
  if (!btn) throw new Error(`botão "${rotulo}" não encontrado no seletor`);
  return btn;
}

function botaoArea(alvo: ParentNode, rotulo: string) {
  const btn = Array.from(
    alvo.querySelectorAll("[data-rebobinando] button"),
  ).find((b) => b.textContent === rotulo);
  if (!btn) throw new Error(`botão da área "${rotulo}" não encontrado`);
  return btn;
}

function areaAtiva(alvo: ParentNode) {
  return alvo.querySelector('[data-rebobinando] button[aria-pressed="true"]');
}

function PalcoRodaComRelogio({ parado }: { parado: boolean }) {
  const dados = obterDadosRetroDemo("completo");
  const tempo = useMotionValue(0);
  // Mantém o relógio correndo mesmo com parado=true para provar que a cena não avança sozinha.
  useReproduzirCena(tempo, 30_000, false);

  return (
    <TempoDaCena.Provider value={tempo}>
      <CenaRodaVida dados={dados} parado={parado} />
    </TempoDaCena.Provider>
  );
}

describe("CenaRodaVida e mancheteDaRoda", () => {
  describe("manchete automática", () => {
    it("destaca que dobrou quando formal é ao menos o dobro do inicial", () => {
      const areas: AreaRodaStory[] = [
        { id: "carreira", rotulo: "Carreira", inicial: 4, formal: 8 },
        { id: "estudos", rotulo: "Estudos", inicial: 6, formal: 8 },
        { id: "rotina", rotulo: "Rotina", inicial: 6, formal: 6 },
      ];

      const manchete = mancheteDaRoda(areas);
      expect(manchete.area?.id).toBe("carreira");
      expect(manchete.dobrou).toBe(true);
      expect(manchete.texto).toBe("Carreira dobrou: 4 → 8");

      const alvo = montarCena(
        <CenaRodaVida
          roda={{ dataInicial: "Início", dataFormal: "Atual", areas }}
          parado
        />,
      );
      expect(alvo.querySelector("h2")?.textContent).toBe(
        "Carreira dobrou: 4 → 8",
      );
    });

    it("escolhe a primeira área na ordem quando há empate no maior salto", () => {
      const areas: AreaRodaStory[] = [
        { id: "carreira", rotulo: "Carreira", inicial: 4, formal: 8 },
        { id: "estudos", rotulo: "Estudos", inicial: 6, formal: 8 },
        { id: "proposito", rotulo: "Propósito", inicial: 5, formal: 9 },
      ];

      const manchete = mancheteDaRoda(areas);
      expect(manchete.area?.rotulo).toBe("Carreira");
      expect(manchete.texto).toBe("Carreira dobrou: 4 → 8");

      const alvo = montarCena(
        <CenaRodaVida
          roda={{ dataInicial: "Início", dataFormal: "Atual", areas }}
          parado
        />,
      );
      expect(alvo.querySelector("h2")?.textContent).toBe(
        "Carreira dobrou: 4 → 8",
      );
    });

    it("usa copy de subida quando a área cresce sem dobrar", () => {
      const areas: AreaRodaStory[] = [
        { id: "comunicacao", rotulo: "Comunicação", inicial: 5, formal: 8 },
        { id: "estudos", rotulo: "Estudos", inicial: 6, formal: 8 },
        { id: "rotina", rotulo: "Rotina", inicial: 6, formal: 6 },
      ];

      const manchete = mancheteDaRoda(areas);
      expect(manchete.area?.id).toBe("comunicacao");
      expect(manchete.dobrou).toBe(false);
      expect(manchete.texto).toBe("Comunicação subiu de 5 para 8");

      const alvo = montarCena(
        <CenaRodaVida
          roda={{ dataInicial: "Início", dataFormal: "Atual", areas }}
          parado
        />,
      );
      expect(alvo.querySelector("h2")?.textContent).toBe(
        "Comunicação subiu de 5 para 8",
      );
    });

    it("exibe copy neutra e sem travessão quando nenhuma área cresceu", () => {
      const areas: AreaRodaStory[] = [
        { id: "carreira", rotulo: "Carreira", inicial: 6, formal: 6 },
        { id: "saude", rotulo: "Bem-estar", inicial: 7, formal: 6 },
        { id: "rotina", rotulo: "Rotina", inicial: 5, formal: 4 },
      ];

      const manchete = mancheteDaRoda(areas);
      expect(manchete.area).toBeNull();
      expect(manchete.dobrou).toBe(false);
      expect(manchete.texto).toBe("Sua roda, do início até agora");

      const alvo = montarCena(
        <CenaRodaVida
          roda={{ dataInicial: "Início", dataFormal: "Atual", areas }}
          parado
        />,
      );
      const titulo = alvo.querySelector("h2")?.textContent ?? "";
      expect(titulo).toBe("Sua roda, do início até agora");
      expect(titulo).not.toMatch(/[\u2013\u2014]/);
      expect(titulo).not.toContain("dobrou");
      expect(titulo).not.toContain("subiu");
    });

    it("não diz dobrou quando a nota inicial é 0 e a formal é 4", () => {
      const areas: AreaRodaStory[] = [
        { id: "carreira", rotulo: "Carreira", inicial: 0, formal: 4 },
        { id: "estudos", rotulo: "Estudos", inicial: 5, formal: 6 },
        { id: "rotina", rotulo: "Rotina", inicial: 6, formal: 6 },
      ];

      const manchete = mancheteDaRoda(areas);
      expect(manchete.area?.id).toBe("carreira");
      expect(manchete.dobrou).toBe(false);
      expect(manchete.texto).toBe("Carreira subiu de 0 para 4");

      const alvo = montarCena(
        <CenaRodaVida
          roda={{ dataInicial: "Início", dataFormal: "Atual", areas }}
          parado
        />,
      );
      const titulo = alvo.querySelector("h2")?.textContent ?? "";
      expect(titulo).toBe("Carreira subiu de 0 para 4");
      expect(titulo).toContain("subiu de 0 para 4");
      expect(titulo).not.toContain("dobrou");
    });
  });

  describe("comparação simultânea no SVG", () => {
    it("renderiza os dois polígonos juntos e troca o tracejado ao alternar para Início", () => {
      const areas = obterDadosRetroDemo("completo").roda!.areas;
      const alvo = montarCena(
        <CenaRodaVida
          roda={{ dataInicial: "Início", dataFormal: "Atual", areas }}
          parado
        />,
      );

      const svg = alvo.querySelector('svg[role="img"]')!;
      const inicial = svg.querySelector('[data-poligono="inicial"]')!;
      const formal = svg.querySelector('[data-poligono="formal"]')!;

      expect(inicial).not.toBeNull();
      expect(formal).not.toBeNull();
      expect(inicial.getAttribute("stroke-dasharray")).toBeTruthy();
      expect(formal.getAttribute("stroke-dasharray")).toBeNull();

      const dInicial = inicial.getAttribute("d");
      const dFormal = formal.getAttribute("d");
      expect(dInicial).toBeTruthy();
      expect(dFormal).toBeTruthy();
      expect(dInicial).not.toBe(dFormal);

      const btnInicio = botaoSeletor(alvo, "Início");
      const btnAtual = botaoSeletor(alvo, "Atual");
      expect(btnInicio.getAttribute("aria-pressed")).toBe("false");
      expect(btnAtual.getAttribute("aria-pressed")).toBe("true");

      act(() => clicar(btnInicio));

      expect(btnInicio.getAttribute("aria-pressed")).toBe("true");
      expect(btnAtual.getAttribute("aria-pressed")).toBe("false");
      expect(svg.querySelector('[data-poligono="inicial"]')).toBe(inicial);
      expect(svg.querySelector('[data-poligono="formal"]')).toBe(formal);
      expect(formal.getAttribute("stroke-dasharray")).toBeTruthy();
      expect(inicial.getAttribute("stroke-dasharray")).toBeNull();
    });
  });

  describe("interação nas áreas, acessibilidade e contratos de props", () => {
    it("funciona com o contrato dados do StoriesPlayer ao selecionar uma área", () => {
      const dados = obterDadosRetroDemo("completo");
      const alvo = montarCena(<CenaRodaVida dados={dados} parado />);

      expect(alvo.querySelector("h2")?.textContent).toBe(
        "Carreira dobrou: 4 → 8",
      );
      expect(botaoSeletor(alvo, "fev. 2026").getAttribute("aria-pressed")).toBe(
        "false",
      );
      expect(botaoSeletor(alvo, "nov. 2026").getAttribute("aria-pressed")).toBe(
        "true",
      );

      const bemEstar = botaoArea(alvo, "Bem-estar");
      const carreira = botaoArea(alvo, "Carreira");
      expect(carreira.getAttribute("aria-pressed")).toBe("true");
      expect(bemEstar.getAttribute("aria-pressed")).toBe("false");
      expect(alvo.querySelector('[aria-live="polite"]')).toBeNull();

      act(() => clicar(bemEstar));

      expect(bemEstar.getAttribute("aria-pressed")).toBe("true");
      expect(carreira.getAttribute("aria-pressed")).toBe("false");
      expect(bemEstar.textContent).toBe("Bem-estar");
      expect(alvo.querySelector('[aria-live="polite"]')?.textContent).toBe(
        "Bem-estar. De 7 para 6.",
      );
    });

    it("funciona com o contrato roda usado pela CenaRodaAgregada", () => {
      const areas = obterDadosRetroDemo("completo").roda!.areas;
      const alvo = montarCena(
        <CenaRodaVida
          roda={{ dataInicial: "Início", dataFormal: "Atual", areas }}
          parado
        />,
      );

      expect(alvo.querySelector("h2")?.textContent).toBe(
        "Carreira dobrou: 4 → 8",
      );
      expect(botaoSeletor(alvo, "Início").getAttribute("aria-pressed")).toBe(
        "false",
      );
      expect(botaoSeletor(alvo, "Atual").getAttribute("aria-pressed")).toBe(
        "true",
      );

      const bemEstar = botaoArea(alvo, "Bem-estar");
      act(() => clicar(bemEstar));

      expect(bemEstar.getAttribute("aria-pressed")).toBe("true");
      expect(bemEstar.textContent).toBe("Bem-estar");
      expect(alvo.querySelector('[aria-live="polite"]')?.textContent).toBe(
        "Bem-estar. De 7 para 6.",
      );
    });
  });

  describe("modo parado", () => {
    it("mantém a primeira área ativa ao avançar 15_000 ms e marca data-parado", () => {
      vi.useFakeTimers();
      const alvo = montarCena(<PalcoRodaComRelogio parado />);

      const secao = alvo.querySelector("section");
      expect(secao?.getAttribute("data-parado")).toBe("true");
      expect(areaAtiva(alvo)?.textContent).toBe("Carreira");

      act(() => {
        vi.advanceTimersByTime(15_000);
      });

      expect(secao?.getAttribute("data-parado")).toBe("true");
      expect(areaAtiva(alvo)?.textContent).toBe("Carreira");
    });
  });
  describe("roda com muitas áreas", () => {
    const ROTULOS = [
      "Carreira", "Finanças", "Saúde física", "Saúde mental", "Família",
      "Relacionamento amoroso", "Amizades", "Estudos", "Lazer", "Espiritualidade",
      "Contribuição social", "Moradia", "Autoconhecimento", "Criatividade",
      "Equilíbrio entre trabalho e vida pessoal", "Propósito",
    ];
    const areas: AreaRodaStory[] = ROTULOS.map((rotulo, i) => ({
      id: `a${i}`,
      rotulo,
      inicial: 3 + (i % 4),
      formal: i === 4 ? 9 : 4 + (i % 4),
    }));

    it("troca os rótulos em volta por fatias tocáveis acima de 8 áreas", () => {
      const alvo = montarCena(
        <CenaRodaVida
          roda={{ dataInicial: "Início", dataFormal: "Atual", areas }}
          parado
        />,
      );

      expect(alvo.querySelectorAll("[data-rebobinando] button")).toHaveLength(0);
      const fatias = alvo.querySelectorAll('svg [role="button"]');
      expect(fatias).toHaveLength(16);
      expect(alvo.querySelector('svg[role="group"]')).not.toBeNull();

      const familia = Array.from(fatias).find(
        (f) => f.getAttribute("aria-label") === "Família. De 3 para 9.",
      )!;
      expect(familia.getAttribute("aria-pressed")).toBe("true");
      expect(familia.getAttribute("tabindex")).toBe("0");

      const longa = Array.from(fatias).find((f) =>
        f.getAttribute("aria-label")?.startsWith("Equilíbrio entre trabalho"),
      )!;
      act(() => clicar(longa));
      expect(longa.getAttribute("aria-pressed")).toBe("true");
      expect(familia.getAttribute("aria-pressed")).toBe("false");
      expect(alvo.querySelector('[aria-live="polite"]')?.textContent).toBe(
        "Equilíbrio entre trabalho e vida pessoal. De 5 para 6.",
      );
    });

    it("mantém os rótulos em volta com até 8 áreas", () => {
      const alvo = montarCena(
        <CenaRodaVida
          roda={{ dataInicial: "Início", dataFormal: "Atual", areas: areas.slice(0, 8) }}
          parado
        />,
      );
      expect(alvo.querySelectorAll("[data-rebobinando] button")).toHaveLength(8);
      expect(alvo.querySelectorAll('svg [role="button"]')).toHaveLength(0);
    });
  });
});
