// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { montar } from "./dom";
import { JovemParaFazer } from "@/components/jovem-para-fazer";
import type { PendenciaJovem } from "@/lib/pendencias-jovem";

vi.mock("@/components/jovem-avaliacoes", () => ({
  AvaliarPendenteButton: () => <button type="button">Avaliar</button>,
}));
vi.mock("@/components/jovem-encontro-acoes", () => ({
  AconteceuJovem: () => <button type="button">Aconteceu</button>,
  NaoAconteceuJovem: () => <button type="button">Não aconteceu</button>,
}));
vi.mock("@/components/jovem-agendar-dialog", () => ({
  JovemAgendarDialog: () => null,
}));
vi.mock("@/components/jovem-retroativo-dialog", () => ({
  JovemRetroativoDialog: () => null,
}));

let desmontarAtual: (() => void) | null = null;

afterEach(() => {
  desmontarAtual?.();
  desmontarAtual = null;
});

const baseProps = {
  encontros: {},
  pendentes: [],
  retro: { duplaId: null, numeros: [] },
  primeiroNome: "Bia",
};

describe("JovemParaFazer — empty-state na Home vs promoção (T062)", () => {
  it("exibe 'Tudo em dia por aqui.' quando o jovem tinha 0 pendências antes da promoção", () => {
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[]}
        totalAntesPromocao={0}
      />
    );
    desmontarAtual = m.desmontar;
    expect(m.alvo.textContent).toContain("Tudo em dia por aqui.");
  });

  it("oculta a seção quando todas as pendências foram promovidas aos destaques", () => {
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[]}
        totalAntesPromocao={2}
      />
    );
    desmontarAtual = m.desmontar;
    expect(m.alvo.innerHTML).toBe("");
    expect(m.alvo.textContent).not.toContain("Tudo em dia por aqui");
  });

  it("mantém itens restantes quando sobra pelo menos 1 pendência não promovida", () => {
    const restante: PendenciaJovem = {
      id: "chamado:ch-1",
      tipo: "chamado",
      prioridade: 50,
      titulo: "Marina respondeu seu pedido",
      destaque: true,
      acao: {
        tipo: "abrir_chamado",
        rotulo: "Ver resposta",
        href: "/jovem/perfil?c=ch-1",
        alvoId: "ch-1",
      },
    };
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[restante]}
        totalAntesPromocao={3}
      />
    );
    desmontarAtual = m.desmontar;
    expect(m.alvo.textContent).toContain("Para fazer agora");
    expect(m.alvo.textContent).toContain("Marina respondeu seu pedido");
  });
});
