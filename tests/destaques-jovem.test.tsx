// @vitest-environment jsdom

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { montar, assentar } from "./dom";
import { JovemParaFazer } from "@/components/jovem-para-fazer";
import type { PendenciaJovem } from "@/lib/pendencias-jovem";

const marcarCombinadoFeitoMock = vi.fn(async (id: string, feito: boolean) => ({ ok: true, id, feito }));
vi.mock("@/lib/actions", () => ({
  marcarCombinadoFeito: (id: string, feito: boolean) => marcarCombinadoFeitoMock(id, feito),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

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

  it("ocultarCombinados evita duplicar combinados abertos quando Meus combinados já está aberto", () => {
    const combinado: PendenciaJovem = {
      id: "combinado:c-1",
      tipo: "combinado",
      prioridade: 80,
      titulo: "Ler capítulo 3 · até 10/12",
      acao: {
        tipo: "marcar_combinado",
        rotulo: "Marcar feito",
        href: "/jovem#combinados-titulo",
        alvoId: "c-1",
      },
    };
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[combinado]}
        totalAntesPromocao={1}
        ocultarCombinados
      />
    );
    desmontarAtual = m.desmontar;
    expect(m.alvo.innerHTML).toBe("");
  });

  it("quando um combinado entra em Para fazer agora, oferece ação direta 'Marcar feito'", async () => {
    marcarCombinadoFeitoMock.mockClear();
    const combinado: PendenciaJovem = {
      id: "combinado:c-2",
      tipo: "combinado",
      prioridade: 80,
      titulo: "Exercícios de fração · até 10/12",
      acao: {
        tipo: "marcar_combinado",
        rotulo: "Marcar feito",
        href: "/jovem#combinados-titulo",
        alvoId: "c-2",
      },
    };
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[combinado]}
      />
    );
    desmontarAtual = m.desmontar;
    const btn = [...m.alvo.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Marcar feito"
    );
    expect(btn).toBeDefined();
    act(() => {
      btn!.click();
    });
    await assentar();
    expect(marcarCombinadoFeitoMock).toHaveBeenCalledWith("c-2", true);
  });
});
