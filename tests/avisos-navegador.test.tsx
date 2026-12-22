// @vitest-environment jsdom

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ demo: vi.fn(() => false), toastErro: vi.fn() }));
vi.mock("@/lib/demo/shared", () => ({ demoAtivoClient: m.demo }));
vi.mock("@/lib/toast", () => ({ toast: { error: m.toastErro } }));

import {
  AvisosNavegador,
  LembretePushNavegador,
  LEMBRETE_PUSH_PRAZO_MS,
  lembretePushElegivel,
} from "@/components/avisos-navegador";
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
    // Microcopy do prompt quieto do Chrome: se a janela não aparecer, o
    // caminho é o ícone de sino na barra de endereços.
    expect(alvo.textContent).toContain("Se nenhuma janela aparecer");
    expect(alvo.textContent).toContain("ícone de sino na barra de endereços");
    expect(alvo.textContent).toContain("escolha Permitir");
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
    expect(alvo.textContent).not.toContain("Se nenhuma janela aparecer");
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
    expect(alvo.textContent).toContain("ícone de sino cortado na barra de endereços");
    expect(alvo.textContent).toContain("escolha Notificações e depois Permitir");
    expect(alvo.textContent).toContain("volte aqui");
    expect(alvo.querySelector("button")).toBeNull();
    desmontar();
  });

  it("permissão já negada ao abrir: mostra os passos de liberação, sem botão e sem pedir de novo", async () => {
    const { Notif } = ambiente("denied");
    const { alvo, desmontar } = montar(<AvisosNavegador />);
    await assentar();
    expect(Notif.requestPermission).not.toHaveBeenCalled();
    expect(alvo.textContent).toContain("Avisos bloqueados neste navegador. Para liberar:");
    expect(alvo.textContent).toContain("ícone de sino cortado na barra de endereços");
    expect(alvo.textContent).toContain("escolha Notificações e depois Permitir");
    expect(alvo.textContent).toContain("Em seguida, volte aqui.");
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

describe("LembretePushNavegador — soft prompt de entrada (nunca popup nativo automático)", () => {
  const CHAVE = "realiza:push-lembrete:conta-teste";
  const montarLembrete = (sinal = 0) =>
    montar(<LembretePushNavegador contaId="conta-teste" sinal={sinal} />);

  beforeEach(() => {
    window.localStorage.clear();
  });

  it("elegibilidade pura: disponível sem marca ou vencida; recente e demais estados, não", () => {
    const agora = 40 * LEMBRETE_PUSH_PRAZO_MS;
    expect(lembretePushElegivel("disponivel", null, agora)).toBe(true);
    expect(lembretePushElegivel("disponivel", agora - 1, agora)).toBe(false);
    expect(lembretePushElegivel("disponivel", agora - LEMBRETE_PUSH_PRAZO_MS, agora)).toBe(true);
    expect(lembretePushElegivel("disponivel", agora + 1000, agora)).toBe(false);
    expect(lembretePushElegivel("negada", null, agora)).toBe(false);
    expect(lembretePushElegivel("inscrita", null, agora)).toBe(false);
    expect(lembretePushElegivel("sem-suporte", null, agora)).toBe(false);
  });

  it("entrada elegível mostra o card sem pedir permissão; Ativar avisos chama o fluxo no clique", async () => {
    const { Notif } = ambiente("default");
    const { alvo, desmontar } = montarLembrete();
    await assentar();
    expect(Notif.requestPermission).not.toHaveBeenCalled();
    expect(alvo.querySelector('[role="dialog"]')).toBeTruthy();
    expect(alvo.textContent).toContain("Receber avisos fora do app?");
    expect(alvo.textContent).toContain("ícone de sino na barra de endereços e escolha Permitir");
    expect(botao(alvo, "Agora não")).toBeTruthy();
    expect(document.activeElement?.textContent).toContain("Agora não");

    act(() => clicar(botao(alvo, "Ativar avisos")));
    await assentar();
    expect(Notif.requestPermission).toHaveBeenCalledTimes(1);
    expect(alvo.textContent).not.toContain("Receber avisos fora do app?");
    // ativou = respondeu: marca gravada encerra a insistência
    expect(Number(window.localStorage.getItem(CHAVE))).toBeGreaterThan(0);
    desmontar();
  });

  it("marca recente esconde; marca vencida (30 dias) reinsinua", async () => {
    ambiente("default");
    window.localStorage.setItem(CHAVE, String(Date.now() - 1000));
    const recente = montarLembrete();
    await assentar();
    expect(recente.alvo.textContent).not.toContain("Receber avisos fora do app?");
    recente.desmontar();

    window.localStorage.setItem(CHAVE, String(Date.now() - LEMBRETE_PUSH_PRAZO_MS - 1000));
    const vencido = montarLembrete();
    await assentar();
    expect(vencido.alvo.textContent).toContain("Receber avisos fora do app?");
    vencido.desmontar();
  });

  it('"Agora não" persiste a marca por conta e fecha', async () => {
    ambiente("default");
    const { alvo, desmontar } = montarLembrete();
    await assentar();
    const antes = Date.now();
    act(() => clicar(botao(alvo, "Agora não")));
    await assentar();
    expect(alvo.textContent).not.toContain("Receber avisos fora do app?");
    const marca = Number(window.localStorage.getItem(CHAVE));
    expect(marca).toBeGreaterThanOrEqual(antes);
    desmontar();
  });

  it("Esc dispensa como Agora não (marca gravada)", async () => {
    ambiente("default");
    const { alvo, desmontar } = montarLembrete();
    await assentar();
    expect(alvo.textContent).toContain("Receber avisos fora do app?");
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await assentar();
    expect(alvo.textContent).not.toContain("Receber avisos fora do app?");
    expect(Number(window.localStorage.getItem(CHAVE))).toBeGreaterThan(0);
    desmontar();
  });

  it("sinal de notificação nova recheca a elegibilidade e mostra se a marca venceu", async () => {
    ambiente("default");
    window.localStorage.setItem(CHAVE, String(Date.now() - 1000));
    const { alvo, atualizar, desmontar } = montarLembrete(0);
    await assentar();
    expect(alvo.textContent).not.toContain("Receber avisos fora do app?");

    window.localStorage.removeItem(CHAVE);
    atualizar(<LembretePushNavegador contaId="conta-teste" sinal={1} />);
    await assentar();
    expect(alvo.textContent).toContain("Receber avisos fora do app?");
    desmontar();
  });

  it("negada, inscrita, demo e sem suporte nunca mostram o card", async () => {
    ambiente("denied");
    const negada = montarLembrete();
    await assentar();
    expect(negada.alvo.textContent).not.toContain("Receber avisos fora do app?");
    negada.desmontar();

    ambiente("granted", true);
    const inscrita = montarLembrete();
    await assentar();
    expect(inscrita.alvo.textContent).not.toContain("Receber avisos fora do app?");
    inscrita.desmontar();

    ambiente("default");
    m.demo.mockReturnValue(true);
    const demo = montarLembrete();
    await assentar();
    expect(demo.alvo.textContent).not.toContain("Receber avisos fora do app?");
    demo.desmontar();
    m.demo.mockReturnValue(false);

    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "");
    const semSuporte = montarLembrete();
    await assentar();
    expect(semSuporte.alvo.textContent).not.toContain("Receber avisos fora do app?");
    semSuporte.desmontar();
  });
});
