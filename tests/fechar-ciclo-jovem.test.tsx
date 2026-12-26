// @vitest-environment jsdom

// O fim do encontro pelo lado do jovem: confirmar abre a avaliação, várias
// pendentes vão em sequência e o passo final diz quem confirma.

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const marcar = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/actions", () => ({
  marcarAconteceuJovem: (id: string) => marcar(id),
  marcarNaoAconteceuJovem: vi.fn(),
  desmarcarEncontro: vi.fn(),
  marcarCombinadoFeito: vi.fn(),
}));
vi.mock("@/lib/actions-jovem", () => ({ desfazerRetroativoJovem: vi.fn() }));
vi.mock("@/components/jovem-agendar-dialog", () => ({
  JovemAgendarDialog: () => null,
}));
vi.mock("@/components/jovem-retroativo-dialog", () => ({
  JovemRetroativoDialog: () => null,
}));
// o diálogo de verdade tem teste próprio: aqui importa o que o host entrega
vi.mock("@/components/jovem-avaliacoes", () => ({
  AvaliarPendenteButton: () => <button type="button">Avaliar</button>,
  AvaliacaoPendenteDialog: ({
    pendente,
    posicao,
    onProxima,
  }: {
    pendente: { encontroId: string };
    posicao?: { atual: number; total: number };
    onProxima?: () => void;
  }) => (
    <div data-testid="dialogo">
      {pendente.encontroId}
      {posicao ? ` ${posicao.atual} de ${posicao.total}` : " única"}
      {onProxima && (
        <button type="button" onClick={onProxima}>
          enviar
        </button>
      )}
    </div>
  ),
}));

import { JovemAvaliacaoEncadeada } from "@/components/jovem-avaliacao-encadeada";
import { AconteceuJovem } from "@/components/jovem-encontro-acoes";
import { JovemParaFazer } from "@/components/jovem-para-fazer";
import { derivarPendencias } from "@/lib/pendencias-jovem";
import type { JovemEncontro } from "@/lib/queries-jovem";
import { assentar, botao, clicar, montar } from "./dom";

const ENCONTRO: JovemEncontro = {
  id: "e1",
  dupla_id: "d1",
  numero: 3,
  data_hora: "2026-12-01T19:00:00-03:00",
  realizado_em: null,
  duracao_min: 60,
  status: "agendado",
  link: null,
  motivo_reagendamento: null,
};

const dialogo = () =>
  document.querySelector('[data-testid="dialogo"]')?.textContent ?? null;

let desmontar: (() => void) | null = null;
afterEach(() => {
  desmontar?.();
  desmontar = null;
  marcar.mockReset();
});

function montarCom(el: React.ReactElement) {
  const m = montar(
    <>
      {el}
      <JovemAvaliacaoEncadeada />
    </>
  );
  desmontar = m.desmontar;
  return m;
}

describe("Já aconteceu", () => {
  it("abre a avaliação só depois do ok do servidor", async () => {
    marcar.mockResolvedValue({ ok: true });
    const m = montarCom(<AconteceuJovem encontro={ENCONTRO} />);
    expect(dialogo()).toBeNull();
    await act(async () => clicar(botao(m.alvo, "Já aconteceu")));
    await assentar();
    expect(marcar).toHaveBeenCalledWith("e1");
    expect(dialogo()).toBe("e1 única");
  });

  it("recusa do servidor não abre nada", async () => {
    marcar.mockResolvedValue({ error: "Esse encontro não está mais agendado." });
    const m = montarCom(<AconteceuJovem encontro={ENCONTRO} />);
    await act(async () => clicar(botao(m.alvo, "Já aconteceu")));
    await assentar();
    expect(dialogo()).toBeNull();
  });
});

describe("Para fazer agora", () => {
  const base = {
    encontros: {},
    retro: { duplaId: null, numeros: [] },
    primeiroNome: "Bia",
  };

  it("duas pendentes: sequência que começa na mais recente", async () => {
    const pendentes = [
      { encontroId: "a", numero: 1, realizado_em: "2026-11-01T19:00:00-03:00", trilha: "dpp" },
      { encontroId: "b", numero: 2, realizado_em: "2026-12-01T19:00:00-03:00", trilha: "dpp" },
    ];
    const m = montarCom(
      <JovemParaFazer
        {...base}
        pendentes={pendentes}
        pendencias={derivarPendencias({
          hoje: "2026-12-10",
          encontros: [],
          documentos: [],
          combinados: [],
          sugestoes: [],
          avisos: [],
          retro: [],
          avaliacoes: pendentes.map((p) => ({
            id: p.encontroId,
            realizadoEm: p.realizado_em,
          })),
        })}
      />
    );
    act(() => clicar(botao(m.alvo, "Avaliar em sequência")));
    await assentar();
    expect(dialogo()).toContain("b 1 de 2");
    act(() => clicar(botao(document.body, "enviar")));
    await assentar();
    expect(dialogo()).toBe("a 2 de 2");
  });

  it("no último encontro diz quem confirma em vez de perguntar", () => {
    const e = { ...ENCONTRO, numero: 16 };
    const m = montarCom(
      <JovemParaFazer
        {...base}
        pendentes={[]}
        encontros={{ e1: { e, ativa: true, esp: false } }}
        pendencias={derivarPendencias({
          hoje: "2026-12-10",
          documentos: [],
          combinados: [],
          sugestoes: [],
          avisos: [],
          retro: [],
          avaliacoes: [],
          encontros: [
            { id: "e1", numero: 16, status: "agendado", dataHora: e.data_hora, comQuem: "Rafa" },
          ],
        })}
      />
    );
    expect(m.alvo.textContent).toContain(
      "Quem confirma o último encontro é Rafa, no registro."
    );
    expect(m.alvo.textContent).not.toContain("Aconteceu?");
  });
});
