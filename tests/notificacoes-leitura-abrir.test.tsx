// @vitest-environment jsdom

// Abrir o sino marca tudo como lido (pedido do usuário, 2026-12-18): uma
// escrita em lote por abertura, badge zerado, nada escrito quando não há
// não-lida, e falha que devolve o badge sem travar o painel. O popover do
// kit é trocado por um controlado mínimo — o que se prova é o handler de
// abertura, não o posicionamento do Base UI.

import type { ReactNode } from "react";
import { createContext, useContext } from "react";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  listar: vi.fn(),
  marcarUma: vi.fn(),
  marcarTodas: vi.fn(),
  toastErro: vi.fn(),
}));

vi.mock("@/lib/actions", () => ({
  listarNotificacoes: m.listar,
  marcarNotificacaoLida: m.marcarUma,
  marcarTodasNotificacoesLidas: m.marcarTodas,
}));
vi.mock("@/lib/toast", () => ({ toast: { error: m.toastErro } }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const PopCtx = createContext<{ open: boolean; onOpenChange: (o: boolean) => void }>({
  open: false,
  onOpenChange: () => {},
});
vi.mock("@/components/ui/popover", () => ({
  Popover: ({ open, onOpenChange, children }: { open: boolean; onOpenChange: (o: boolean) => void; children: ReactNode }) => (
    <PopCtx.Provider value={{ open, onOpenChange }}>{children}</PopCtx.Provider>
  ),
  PopoverTrigger: ({ children, ...props }: { children: ReactNode } & Record<string, unknown>) => {
    const { open, onOpenChange } = useContext(PopCtx);
    return (
      <button type="button" {...props} onClick={() => onOpenChange(!open)}>
        {children}
      </button>
    );
  },
  PopoverContent: ({ children }: { children: ReactNode }) => {
    const { open } = useContext(PopCtx);
    return open ? <div role="dialog">{children}</div> : null;
  },
  PopoverTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));

import { NotificacoesBell, NotificacoesProvider } from "@/components/notificacoes";
import type { Notificacao } from "@/lib/types";
import { assentar, clicar, montar } from "./dom";

function notif(id: string, lida = false): Notificacao {
  return {
    id,
    tipo: "comunicado",
    titulo: `Aviso ${id}`,
    corpo: null,
    href: null,
    lida_em: lida ? "2026-12-17T10:00:00Z" : null,
    created_at: "2026-12-17T09:00:00Z",
    created_by: null,
  } as Notificacao;
}

function sino(inicial: { itens: Notificacao[]; naoLidas: number }) {
  return montar(
    <NotificacoesProvider inicial={inicial}>
      <NotificacoesBell side="bottom" align="end" />
    </NotificacoesProvider>
  );
}

const gatilho = (alvo: HTMLElement) =>
  alvo.querySelector<HTMLButtonElement>('button[aria-label^="Notificações"]')!;

beforeEach(() => {
  vi.clearAllMocks();
  m.marcarTodas.mockResolvedValue({ ok: true });
  m.marcarUma.mockResolvedValue({ ok: true });
});

describe("NotificacoesBell — abrir marca como lidas", () => {
  it("abrir com não-lidas: uma escrita em lote, badge 0, itens destacados como novos", async () => {
    const itens = [notif("a"), notif("b"), notif("c", true)];
    m.listar.mockResolvedValue({ ok: true, itens, naoLidas: 2 });
    const { alvo, desmontar } = sino({ itens, naoLidas: 2 });
    expect(gatilho(alvo).getAttribute("aria-label")).toBe("Notificações, 2 não lidas");

    act(() => clicar(gatilho(alvo)));
    await assentar();

    expect(m.marcarTodas).toHaveBeenCalledTimes(1);
    expect(m.marcarUma).not.toHaveBeenCalled();
    expect(gatilho(alvo).getAttribute("aria-label")).toBe("Notificações");
    // lidas na hora, mas a abertura ainda mostra quais chegaram
    const dialogo = alvo.querySelector('[role="dialog"]')!;
    expect(dialogo.textContent).toContain("Nova · Aviso a");
    expect(dialogo.textContent).toContain("Nova · Aviso b");
    expect(dialogo.textContent).not.toContain("Nova · Aviso c");
    expect(dialogo.textContent).not.toContain("Não lida");
    // sem botão individual morto: tudo já está lido
    expect(dialogo.querySelector('button[aria-label="Marcar como lida"]')).toBeNull();
    desmontar();
  });

  it("abrir sem não-lidas: nenhuma escrita", async () => {
    const itens = [notif("a", true)];
    m.listar.mockResolvedValue({ ok: true, itens, naoLidas: 0 });
    const { alvo, desmontar } = sino({ itens, naoLidas: 0 });
    act(() => clicar(gatilho(alvo)));
    await assentar();
    expect(m.listar).toHaveBeenCalledTimes(1);
    expect(m.marcarTodas).not.toHaveBeenCalled();
    desmontar();
  });

  it("reabrir depois de zerado não escreve de novo", async () => {
    const itens = [notif("a")];
    m.listar
      .mockResolvedValueOnce({ ok: true, itens, naoLidas: 1 })
      .mockResolvedValue({ ok: true, itens: [{ ...itens[0], lida_em: "2026-12-18T10:00:00Z" }], naoLidas: 0 });
    const { alvo, desmontar } = sino({ itens, naoLidas: 1 });
    act(() => clicar(gatilho(alvo)));
    await assentar();
    act(() => clicar(gatilho(alvo))); // fecha
    await assentar();
    act(() => clicar(gatilho(alvo))); // reabre
    await assentar();
    expect(m.marcarTodas).toHaveBeenCalledTimes(1);
    // a segunda abertura não herda o destaque da primeira
    expect(alvo.querySelector('[role="dialog"]')!.textContent).not.toContain("Nova ·");
    desmontar();
  });

  it("não-lida além das 15 carregadas (só no contador) também dispara a leitura", async () => {
    const itens = [notif("a", true)];
    m.listar.mockResolvedValue({ ok: true, itens, naoLidas: 4 });
    const { alvo, desmontar } = sino({ itens, naoLidas: 4 });
    act(() => clicar(gatilho(alvo)));
    await assentar();
    expect(m.marcarTodas).toHaveBeenCalledTimes(1);
    expect(gatilho(alvo).getAttribute("aria-label")).toBe("Notificações");
    desmontar();
  });

  it("falha da escrita: badge volta, sem toast, e o painel segue aberto", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const itens = [notif("a")];
    m.listar.mockResolvedValue({ ok: true, itens, naoLidas: 1 });
    m.marcarTodas.mockResolvedValue({ error: "Não foi possível marcar como lidas." });
    const { alvo, desmontar } = sino({ itens, naoLidas: 1 });
    act(() => clicar(gatilho(alvo)));
    await assentar();
    await assentar();
    expect(m.marcarTodas).toHaveBeenCalledTimes(1);
    expect(m.toastErro).not.toHaveBeenCalled();
    expect(gatilho(alvo).getAttribute("aria-label")).toBe("Notificações, 1 não lida");
    expect(alvo.querySelector('[role="dialog"]')).not.toBeNull();
    log.mockRestore();
    desmontar();
  });

  it("falha do refetch na abertura cai no estado atual e ainda lê", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.listar.mockRejectedValue(new Error("rede"));
    const { alvo, desmontar } = sino({ itens: [notif("a")], naoLidas: 1 });
    act(() => clicar(gatilho(alvo)));
    await assentar();
    expect(m.marcarTodas).toHaveBeenCalledTimes(1);
    expect(gatilho(alvo).getAttribute("aria-label")).toBe("Notificações");
    log.mockRestore();
    desmontar();
  });
});
