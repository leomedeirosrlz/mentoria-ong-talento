// public/sw.js roda num contexto de service worker — aqui o arquivo é
// avaliado num `self` falso que captura os listeners, e os eventos push e
// notificationclick são disparados à mão.

import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

const FONTE = readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
const ORIGEM = "https://mentoria.realiza.vc";

function carregar(abas: { url: string; focus: () => Promise<void>; navigate?: (u: string) => Promise<void> }[] = []) {
  const ouvintes: Record<string, (e: unknown) => void> = {};
  const showNotification = vi.fn(async () => {});
  const openWindow = vi.fn(async () => null);
  const self = {
    location: { origin: ORIGEM },
    registration: { showNotification },
    clients: { claim: vi.fn(), matchAll: vi.fn(async () => abas), openWindow },
    skipWaiting: vi.fn(),
    addEventListener: (tipo: string, fn: (e: unknown) => void) => {
      ouvintes[tipo] = fn;
    },
  };
  vm.runInNewContext(FONTE, { self, URL });
  async function disparar(tipo: string, e: Record<string, unknown>) {
    let espera: Promise<unknown> = Promise.resolve();
    ouvintes[tipo]({ ...e, waitUntil: (p: Promise<unknown>) => (espera = p) });
    await espera;
  }
  return { disparar, showNotification, openWindow };
}

const dados = (obj: unknown) => ({ json: () => obj, text: () => JSON.stringify(obj) });

describe("public/sw.js", () => {
  it("push mostra a notificação com título, corpo, tag e url interna", async () => {
    const { disparar, showNotification } = carregar();
    await disparar("push", { data: dados({ title: "Nova dupla", body: "Oi", url: "/duplas/1", tag: "notif-1" }) });
    expect(showNotification).toHaveBeenCalledWith(
      "Nova dupla",
      expect.objectContaining({ body: "Oi", tag: "notif-1", renotify: true, data: { url: "/duplas/1" } })
    );
  });

  it("url externa no payload vira raiz", async () => {
    const { disparar, showNotification } = carregar();
    await disparar("push", { data: dados({ title: "x", url: "https://evil.com" }) });
    expect(showNotification).toHaveBeenCalledWith("x", expect.objectContaining({ data: { url: "/" } }));
    await disparar("push", { data: dados({ title: "x", url: "//evil.com" }) });
    expect(showNotification).toHaveBeenLastCalledWith("x", expect.objectContaining({ data: { url: "/" } }));
  });

  it("clique foca a aba do app e navega pro destino", async () => {
    const aba = { url: `${ORIGEM}/agenda`, focus: vi.fn(async () => {}), navigate: vi.fn(async () => {}) };
    const { disparar, openWindow } = carregar([aba]);
    const close = vi.fn();
    await disparar("notificationclick", { notification: { close, data: { url: "/duplas/1" } } });
    expect(close).toHaveBeenCalled();
    expect(aba.focus).toHaveBeenCalled();
    expect(aba.navigate).toHaveBeenCalledWith(`${ORIGEM}/duplas/1`);
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("sem aba do app aberta, abre uma nova no destino", async () => {
    const { disparar, openWindow } = carregar([]);
    await disparar("notificationclick", { notification: { close: vi.fn(), data: { url: "/avisos" } } });
    expect(openWindow).toHaveBeenCalledWith(`${ORIGEM}/avisos`);
  });
});
