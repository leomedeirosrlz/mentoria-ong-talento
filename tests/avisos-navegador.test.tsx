// @vitest-environment jsdom

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ demo: vi.fn(() => false), toastErro: vi.fn() }));
vi.mock("@/lib/demo/shared", () => ({ demoAtivoClient: m.demo }));
vi.mock("@/lib/toast", () => ({ toast: { error: m.toastErro } }));

import { AvisosNavegador } from "@/components/avisos-navegador";
import { assentar, botao, clicar, montar } from "./dom";

const SUB_JSON = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "x", auth: "y" } };

function ambiente(permissao: NotificationPermission, inscrito = false) {
  const sub = {
    endpoint: SUB_JSON.endpoint,
    toJSON: () => SUB_JSON,
    unsubscribe: vi.fn(async () => true),
  };
  const pushManager = {
    getSubscription: vi.fn(async () => (inscrito ? sub : null)),
    subscribe: vi.fn(async () => sub),
  };
  const reg = { pushManager };
  const sw = {
    getRegistration: vi.fn(async () => (inscrito ? reg : undefined)),
    register: vi.fn(async () => reg),
    ready: Promise.resolve(reg),
  };
  Object.defineProperty(navigator, "serviceWorker", { value: sw, configurable: true });
  (window as unknown as { PushManager: unknown }).PushManager = function PushManager() {};
  const Notif = { permission: permissao, requestPermission: vi.fn(async () => "granted") };
  (window as unknown as { Notification: unknown }).Notification = Notif;
  (globalThis as unknown as { Notification: unknown }).Notification = Notif;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (!init || init.method === undefined) return new Response(JSON.stringify({ inscrita: inscrito }));
    if (init.method === "POST") return new Response(JSON.stringify({ ok: true }));
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { sw, Notif, pushManager, sub, fetchMock };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.demo.mockReturnValue(false);
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "AQID_-8");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("AvisosNavegador — opt-in do push no sininho", () => {
  it("ao montar NÃO pede permissão nem registra o service worker", async () => {
    const { sw, Notif } = ambiente("default");
    const { alvo, desmontar } = montar(<AvisosNavegador />);
    await assentar();
    expect(Notif.requestPermission).not.toHaveBeenCalled();
    expect(sw.register).not.toHaveBeenCalled();
    expect(alvo.textContent).toContain("Receba avisos neste navegador");
    expect(botao(alvo, "Ativar")).toBeTruthy();
    desmontar();
  });

  it("Ativar: pede permissão no clique, registra o SW depois e salva a inscrição", async () => {
    const { sw, Notif, pushManager, fetchMock } = ambiente("default");
    const { alvo, desmontar } = montar(<AvisosNavegador />);
    await assentar();
    act(() => clicar(botao(alvo, "Ativar")));
    await assentar();

    expect(Notif.requestPermission).toHaveBeenCalledTimes(1);
    expect(sw.register).toHaveBeenCalledWith("/sw.js", { scope: "/", updateViaCache: "none" });
    expect(Notif.requestPermission.mock.invocationCallOrder[0]).toBeLessThan(
      sw.register.mock.invocationCallOrder[0]
    );
    expect(pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true })
    );
    const post = fetchMock.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === "POST");
    expect(JSON.parse((post![1] as RequestInit).body as string)).toEqual(SUB_JSON);
    expect(alvo.textContent).toContain("Avisos neste navegador ativos");
    expect(botao(alvo, "Desativar")).toBeTruthy();
    desmontar();
  });

  it("permissão negada no clique: não registra SW e mostra o estado bloqueado", async () => {
    const { sw, Notif } = ambiente("default");
    Notif.requestPermission.mockResolvedValue("denied");
    const { alvo, desmontar } = montar(<AvisosNavegador />);
    await assentar();
    act(() => clicar(botao(alvo, "Ativar")));
    await assentar();
    expect(sw.register).not.toHaveBeenCalled();
    expect(alvo.textContent).toContain("Avisos bloqueados");
    expect(alvo.querySelector("button")).toBeNull();
    desmontar();
  });

  it("inscrita: Desativar remove no servidor e cancela no navegador", async () => {
    const { sub, fetchMock } = ambiente("granted", true);
    const { alvo, desmontar } = montar(<AvisosNavegador />);
    await assentar();
    expect(alvo.textContent).toContain("ativos");
    act(() => clicar(botao(alvo, "Desativar")));
    await assentar();
    const del = fetchMock.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === "DELETE");
    expect(JSON.parse((del![1] as RequestInit).body as string)).toEqual({ endpoint: SUB_JSON.endpoint });
    expect(sub.unsubscribe).toHaveBeenCalled();
    expect(botao(alvo, "Ativar")).toBeTruthy();
    desmontar();
  });

  it("sem suporte (sem chave pública ou sem API) não renderiza nada", async () => {
    ambiente("default");
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "");
    const { alvo, desmontar } = montar(<AvisosNavegador />);
    await assentar();
    expect(alvo.textContent).toBe("");
    desmontar();
  });

  it("demo não mostra o opt-in", async () => {
    ambiente("default");
    m.demo.mockReturnValue(true);
    const { alvo, desmontar } = montar(<AvisosNavegador />);
    await assentar();
    expect(alvo.textContent).toBe("");
    desmontar();
  });

  it("falha ao salvar no servidor vira toast em pt-BR", async () => {
    const { fetchMock } = ambiente("default");
    fetchMock.mockImplementation(async (_u: string, init?: RequestInit) =>
      init?.method === "POST"
        ? new Response(JSON.stringify({ error: "Este navegador já recebe avisos de outra conta." }), { status: 409 })
        : new Response(JSON.stringify({ inscrita: false }))
    );
    const { alvo, desmontar } = montar(<AvisosNavegador />);
    await assentar();
    act(() => clicar(botao(alvo, "Ativar")));
    await assentar();
    expect(m.toastErro).toHaveBeenCalledWith("Este navegador já recebe avisos de outra conta.");
    desmontar();
  });
});
