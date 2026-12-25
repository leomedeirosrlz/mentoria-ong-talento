// @vitest-environment jsdom

// Fechar um modal pela interface desfaz a entrada que ele empilhou no
// histórico. Esse passo não pode chegar ao roteador: para o Next, popstate é
// navegação, e ela descarta a que estava em curso (o filtro de Registros não
// aplicava). O voltar de verdade continua chegando.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ouvirVoltar } from "@/lib/pilha-de-modais";
import { useFecharNoVoltar } from "@/lib/use-fechar-no-voltar";
import { montar } from "./dom";

function Modal({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  useFecharNoVoltar(aberto, fechar);
  return null;
}

const roteador = vi.fn();
const assentar = () => act(() => new Promise((r) => setTimeout(r, 60)));

// a ordem é a do app: instrumentation-client registra antes do roteador. O
// Chrome respeita só a ordem de registro, e este jsdom também passaria com
// captura: não troque uma coisa pela outra.
ouvirVoltar();

beforeEach(() => {
  roteador.mockClear();
  window.addEventListener("popstate", roteador);
});
afterEach(() => window.removeEventListener("popstate", roteador));

describe("useFecharNoVoltar", () => {
  it("fechar pela interface desfaz a entrada sem o roteador ver", async () => {
    const fechar = vi.fn();
    const m = montar(<Modal aberto={false} fechar={fechar} />);
    m.atualizar(<Modal aberto fechar={fechar} />);
    await assentar();
    expect(window.history.state?.__modalVoltar).toBeTruthy();

    m.atualizar(<Modal aberto={false} fechar={fechar} />);
    await assentar();
    expect(window.history.state?.__modalVoltar).toBeUndefined();
    expect(roteador).not.toHaveBeenCalled();
    expect(fechar).not.toHaveBeenCalled();
    m.desmontar();
  });

  it("o voltar da pessoa fecha o modal e chega ao roteador", async () => {
    const fechar = vi.fn();
    const m = montar(<Modal aberto fechar={fechar} />);
    await assentar();
    window.history.back();
    await assentar();
    expect(fechar).toHaveBeenCalledTimes(1);
    expect(roteador).toHaveBeenCalledTimes(1);
    m.desmontar();
  });

  it("depois de um fechamento silencioso, o voltar seguinte chega ao roteador", async () => {
    window.history.pushState({}, "", "/outra");
    const m = montar(<Modal aberto fechar={() => {}} />);
    await assentar();
    m.atualizar(<Modal aberto={false} fechar={() => {}} />);
    await assentar();
    expect(roteador).not.toHaveBeenCalled();
    window.history.back();
    await assentar();
    expect(roteador).toHaveBeenCalledTimes(1);
    m.desmontar();
  });
});

it("o ouvinte é registrado antes da hidratação", () => {
  const fonte = readFileSync(resolve("src/instrumentation-client.ts"), "utf8");
  expect(fonte).toMatch(/^ouvirVoltar\(\);$/m);
});
