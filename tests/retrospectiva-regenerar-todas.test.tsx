// @vitest-environment jsdom
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clicar, montar } from "./dom";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));

import { RegenerarTodasRetrospectivas } from "@/components/retrospectiva/regenerar-todas";

vi.stubGlobal("fetch", mocks.fetch);

const URL_STREAM = "/api/retrospectivas/regenerar-stream";

function contadores(processados: number, versaoCriada: number) {
  return {
    elegiveis: 3,
    processados,
    comCarga: processados,
    semCarga: 0,
    falhasMint: 0,
    falhasCarga: 0,
    rascunhosOk: processados,
    versaoCriada,
    semAlteracao: 0,
    falhasEscrita: 0,
  };
}

function evento(tipo: string, processados: number, criadas: number, cursorToken: string | null) {
  return `data: ${JSON.stringify({ tipo, contadores: contadores(processados, criadas), cursorToken })}\n\n`;
}

function respostaStream(texto: string) {
  const bytes = new TextEncoder().encode(texto);
  let entregue = false;
  return {
    ok: true,
    status: 200,
    headers: {
      get: (n: string) =>
        n.toLowerCase() === "content-type" ? "text/event-stream; charset=utf-8" : null,
    },
    body: {
      getReader: () => ({
        read: async () => {
          if (entregue) return { done: true, value: undefined };
          entregue = true;
          return { done: false, value: bytes };
        },
      }),
    },
    json: async () => ({}),
  };
}

function respostaJsonErro(error: string, status = 403) {
  return {
    ok: false,
    status,
    headers: { get: () => "application/json" },
    body: null,
    json: async () => ({ error }),
  };
}

function botao(texto: string) {
  return [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === texto,
  );
}

async function esperar() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function abrirEConfirmar() {
  act(() => clicar(botao("Regenerar todas")!));
  await esperar();
  const confirmar = [...document.querySelectorAll("[role=dialog] button")].find(
    (b) => b.textContent?.trim() === "Regenerar todas",
  )!;
  act(() => clicar(confirmar));
  await esperar();
  await esperar();
}

function corpoChamada(n: number) {
  return JSON.parse(mocks.fetch.mock.calls[n][1].body as string);
}

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = "";
});

describe("Regenerar todas (stream SSE)", () => {
  it("só dispara depois da confirmação e o progresso chega por evento", async () => {
    mocks.fetch.mockResolvedValueOnce(
      respostaStream(
        ": ok\n\n" +
          evento("progresso", 0, 0, null) +
          evento("progresso", 2, 2, "t1") +
          evento("concluido", 3, 3, null),
      ),
    );
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);

    act(() => clicar(botao("Regenerar todas")!));
    await esperar();
    expect(document.body.textContent).toContain("Regenerar todas as retrospectivas?");
    expect(mocks.fetch).not.toHaveBeenCalled();

    const confirmar = [...document.querySelectorAll("[role=dialog] button")].find(
      (b) => b.textContent?.trim() === "Regenerar todas",
    )!;
    act(() => clicar(confirmar));
    await esperar();
    await esperar();
    await esperar();

    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.fetch.mock.calls[0][0]).toBe(URL_STREAM);
    expect(corpoChamada(0)).toEqual({ cursorToken: null });
    expect(document.body.textContent).toContain("Retrospectivas regeneradas");
    expect(document.body.textContent).toContain("3 de 3 leitores");
    expect(document.body.textContent).toContain("3 versões novas");
    expect(mocks.refresh).toHaveBeenCalled();
    desmontar();
  });

  it("erro pré-stream (gate) aparece e a tela não fica rodando", async () => {
    mocks.fetch.mockResolvedValueOnce(
      respostaJsonErro(
        "persistir recusado: exige confirm=1 e RETROSPECTIVA_LOTE_PERSISTIR=1 no deploy",
      ),
    );
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    await abrirEConfirmar();
    await esperar();

    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "RETROSPECTIVA_LOTE_PERSISTIR",
    );
    expect(botao("Parar")).toBeUndefined();
    expect(botao("Fechar")).toBeTruthy();
    desmontar();
  });

  it("redirect pro login (sessão caída) vira mensagem de sessão expirada", async () => {
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      redirected: true,
      headers: { get: () => "text/html" },
      body: {},
      json: async () => {
        throw new Error("not json");
      },
    });
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    await abrirEConfirmar();
    await esperar();

    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "sessão expirou",
    );
    expect(botao("Parar")).toBeUndefined();
    desmontar();
  });

  it("evento de erro no meio: erro visível e Continuar retoma do último cursor", async () => {
    mocks.fetch
      .mockResolvedValueOnce(
        respostaStream(
          evento("progresso", 1, 1, "t1") +
            `data: ${JSON.stringify({ tipo: "erro", mensagem: "Não consegui preparar a lista de leitores. Feche e tente de novo.", cursorToken: "t1" })}\n\n`,
        ),
      )
      .mockResolvedValueOnce(
        respostaStream(evento("concluido", 2, 2, null)),
      );
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    await abrirEConfirmar();
    await esperar();
    await esperar();

    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "Não consegui preparar",
    );
    expect(botao("Continuar")).toBeTruthy();

    act(() => clicar(botao("Continuar")!));
    await esperar();
    await esperar();
    expect(corpoChamada(1)).toEqual({ cursorToken: "t1" });
    expect(document.body.textContent).toContain("Retrospectivas regeneradas");
    expect(document.body.textContent).toContain("3 de 3 leitores");
    desmontar();
  });

  it("queda da conexão no meio do stream sai para erro visível com Continuar", async () => {
    const bytes = new TextEncoder().encode(evento("progresso", 1, 1, "t1"));
    let leituras = 0;
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => "text/event-stream; charset=utf-8" },
      body: {
        getReader: () => ({
          read: async () => {
            leituras += 1;
            if (leituras === 1) return { done: false, value: bytes };
            throw new Error("network error");
          },
        }),
      },
      json: async () => ({}),
    });
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    await abrirEConfirmar();
    await esperar();
    await esperar();
    await esperar();

    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "conexão com o servidor caiu",
    );
    expect(botao("Parar")).toBeUndefined();
    expect(botao("Continuar")).toBeTruthy();
    expect(botao("Fechar")).toBeTruthy();
    desmontar();
  });

  it("stream que fecha sem evento final vira erro visível, nunca rodando eterno", async () => {
    mocks.fetch.mockResolvedValueOnce(
      respostaStream(evento("progresso", 1, 1, "t1")),
    );
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    await abrirEConfirmar();
    await esperar();
    await esperar();

    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "antes do fim",
    );
    expect(botao("Parar")).toBeUndefined();
    expect(botao("Continuar")).toBeTruthy();
    desmontar();
  });

  it("Parar aborta a conexão e guarda o último cursor para continuar", async () => {
    const encoder = new TextEncoder();
    const primeiro = encoder.encode(evento("progresso", 1, 1, "t1"));
    let signal: AbortSignal | undefined;
    mocks.fetch
      .mockImplementationOnce((_url: string, init: { signal: AbortSignal }) => {
        signal = init.signal;
        let n = 0;
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => "text/event-stream; charset=utf-8" },
          body: {
            getReader: () => ({
              read: () =>
                new Promise<{ done: boolean; value?: Uint8Array }>((resolve, reject) => {
                  n += 1;
                  if (n === 1) resolve({ done: false, value: primeiro });
                  else
                    signal?.addEventListener(
                      "abort",
                      () => reject(new Error("aborted")),
                      { once: true },
                    );
                }),
            }),
          },
          json: async () => ({}),
        });
      })
      .mockResolvedValueOnce(respostaStream(evento("concluido", 2, 2, null)));

    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    await abrirEConfirmar();
    // ainda rodando, esperando a próxima pessoa no servidor
    expect(botao("Parar")).toBeTruthy();

    act(() => clicar(botao("Parar")!));
    await esperar();
    await esperar();

    expect(botao("Parar")).toBeUndefined();
    expect(document.querySelector("[role=alert]")).toBeNull();
    expect(botao("Continuar")).toBeTruthy();

    act(() => clicar(botao("Continuar")!));
    await esperar();
    await esperar();
    expect(corpoChamada(1)).toEqual({ cursorToken: "t1" });
    expect(document.body.textContent).toContain("Retrospectivas regeneradas");
    desmontar();
  });
});
