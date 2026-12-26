// @vitest-environment jsdom

// Cartões de ação da Liza: o Confirmar (de verdade e da demonstração) e os
// horários em comum, do "não há" ao toque num horário.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement, type ReactElement } from "react";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn() }),
}));
vi.mock("@/lib/actions-plano", () => ({ combinarPlano: vi.fn() }));

import { ultimaConfirmacao, CardConfirmacao, CardHorarios, PedirParaLiza } from "@/components/assistente-cards";
import type { UiConfirmacao, UiHorarios } from "@/lib/ia/ui";
import { assentar, botao, clicar, montar } from "./dom";

const fetchMock = vi.fn();
let desmontar: (() => void) | null = null;
const tela = (el: ReactElement) => {
  const t = montar(el);
  desmontar = t.desmontar;
  return t.alvo;
};

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  desmontar?.();
  desmontar = null;
  vi.unstubAllGlobals();
});

const confirmacao = (extra: Partial<UiConfirmacao> = {}): UiConfirmacao => ({
  kind: "confirmacao",
  confirmacao_id: "c1",
  tool: "desmarcar_encontro",
  args: { encontro_id: "e1" },
  resumo: "Desmarcar o 5º encontro",
  expira_em_minutos: 10,
  ...extra,
});

async function confirmar(alvo: HTMLElement) {
  act(() => clicar(botao(alvo, "Pode fazer")));
  await assentar();
}

const responder = (corpo: unknown, status = 200) =>
  fetchMock.mockResolvedValue(new Response(JSON.stringify(corpo), { status }));

describe("CardConfirmacao — texto inteiro e prévia que mudou", () => {
  it("mostra o texto longo inteiro, com rolagem própria e foco por teclado", () => {
    const longo = "palavra ".repeat(600).trim();
    const alvo = tela(
      createElement(CardConfirmacao, {
        b: confirmacao({ textos: [{ rotulo: "Mensagem", texto: longo }] }),
      })
    );
    const caixa = alvo.querySelector<HTMLElement>('[role="region"][aria-label="Mensagem"]')!;
    expect(caixa.textContent).toBe(longo);
    expect(caixa.tabIndex).toBe(0);
    expect(caixa.className).toContain("overflow-y-auto");
    expect(caixa.className).toContain("max-h-");
  });

  it("troca pela prévia nova e só confirma a nova", async () => {
    responder({
      ok: false,
      erro: "Isso mudou desde que você pediu. Confira de novo.",
      previa: {
        confirmacao_id: "c2",
        args: { encontro_id: "e1" },
        resumo: "Desmarcar o 5º encontro, de 07/01",
        expira_em_minutos: 10,
      },
    });
    const alvo = tela(createElement(CardConfirmacao, { b: confirmacao() }));
    await confirmar(alvo);
    expect(alvo.textContent).toContain("de 07/01");
    expect(alvo.textContent).toContain("Isso mudou desde que você pediu");
    responder({ ok: true, dados: { ok: true } });
    await confirmar(alvo);
    const corpo = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(corpo.confirmacao_id).toBe("c2");
  });
});

describe("CardConfirmacao", () => {
  it("nada sai antes do toque", () => {
    tela(createElement(CardConfirmacao, { b: confirmacao() }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("simulada não chama a rede e diz que nada foi gravado", async () => {
    const alvo = tela(createElement(CardConfirmacao, { b: confirmacao({ simulada: true }) }));
    await confirmar(alvo);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(alvo.textContent).toContain("Na demonstração nada é gravado");
  });

  it("de verdade chama a rota com a prévia e atualiza a página", async () => {
    responder({ ok: true, dados: { ok: true } });
    const alvo = tela(createElement(CardConfirmacao, { b: confirmacao() }));
    await confirmar(alvo);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/ia/confirmacao");
    expect(JSON.parse(init.body)).toMatchObject({
      confirmacao_id: "c1",
      tool: "desmarcar_encontro",
      args: { encontro_id: "e1" },
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(ultimaConfirmacao()).toBeGreaterThan(0);
    expect(alvo.textContent).toContain("Pronto");
    expect(alvo.textContent).not.toContain("demonstração");
  });

  it("recusa mostra o motivo sem dizer que foi feito", async () => {
    responder({ ok: false, erro: "Esse encontro já aconteceu." });
    const alvo = tela(createElement(CardConfirmacao, { b: confirmacao() }));
    await confirmar(alvo);
    expect(alvo.textContent).toContain("Esse encontro já aconteceu.");
    expect(alvo.textContent).toContain("Não foi feito");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("falha de transporte deixa tentar de novo", async () => {
    responder({}, 500);
    const alvo = tela(createElement(CardConfirmacao, { b: confirmacao() }));
    await confirmar(alvo);
    expect(botao(alvo, "Pode fazer").disabled).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });
});

const horarios = (extra: Partial<UiHorarios>): UiHorarios => ({
  kind: "horarios",
  dupla_id: "d1",
  mentorado: "Bia Souza",
  situacao: "em_comum",
  dias: 7,
  janelas: [],
  ...extra,
});

function cartao(b: UiHorarios) {
  const pedir = vi.fn();
  const alvo = tela(
    createElement(PedirParaLiza.Provider, { value: pedir }, createElement(CardHorarios, { b }))
  );
  return { alvo, pedir };
}

describe("CardHorarios", () => {
  it.each([
    ["falta_jovem", "Bia ainda não marcou", "Pedir pra Bia marcar", /mensagem pedindo pra Bia/],
    ["falta_mentor", "Falta você marcar", "Marcar os meus", /marcar meus horários/],
    ["faltam_os_dois", "Nem você nem Bia", "Começar pelos meus", /marcar meus horários/],
    ["sem_intersecao", "não se cruzam", "Escrever pra combinar", /mensagem pra Bia/],
  ] as const)("%s diz o que falta e leva ao próximo passo", (situacao, texto, acao, frase) => {
    const { alvo, pedir } = cartao(horarios({ situacao }));
    expect(alvo.textContent).toContain(texto);
    act(() => clicar(botao(alvo, acao)));
    expect(pedir).toHaveBeenCalledWith(expect.stringMatching(frase));
  });

  it("em_comum sem janela na semana não oferece botão", () => {
    const { alvo } = cartao(horarios({}));
    expect(alvo.textContent).toContain("Nenhum horário em comum nos próximos 7 dias.");
    expect(alvo.querySelector("button")).toBeNull();
  });

  it("toque no horário pede com o dia e a data; o ocupado não é botão", () => {
    const { alvo, pedir } = cartao(
      horarios({
        janelas: [
          { data: "2030-12-12", dia: "qui", periodo: "tarde", ocupada: false },
          { data: "2030-12-12", dia: "qui", periodo: "noite", ocupada: true },
        ],
      })
    );
    const botoes = alvo.querySelectorAll("button");
    expect(botoes).toHaveLength(1);
    expect(alvo.textContent).toContain("você já tem encontro");
    act(() => clicar(botoes[0]));
    expect(pedir).toHaveBeenCalledExactlyOnceWith("Quero marcar com Bia quinta, 12/12, à tarde");
  });
});
