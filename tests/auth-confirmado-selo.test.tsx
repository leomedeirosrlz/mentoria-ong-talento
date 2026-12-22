// @vitest-environment jsdom

// m1 do review 756e0499: /auth/confirmado é rota pública e monta o
// Confirmado sem verificação nenhuma — visitar a rota direta não pode
// escrever o selo "Usado por último". A aba que abre o link só deposita o
// handoff; quem grava `link` é a aba que pediu (entrar(session, "link")) ou
// o gesto explícito com sessão (confirmar.tsx), coberto em
// auth-confirm.test.tsx.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createAuthClient: () => ({ auth }) }));

import { Confirmado } from "@/app/auth/confirmado/confirmado";
import { assentar, montar } from "./dom";

beforeEach(() => {
  document.cookie = "ultimo_metodo_login=; path=/; max-age=0";
  vi.spyOn(window, "close").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("Confirmado (/auth/confirmado) não grava o selo", () => {
  it("rota direta, sem sessão: nenhum cookie ultimo_metodo_login", async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    const { desmontar } = montar(<Confirmado next="/" />);
    await assentar();
    expect(document.cookie).not.toContain("ultimo_metodo_login=");
    desmontar();
  });

  it("com sessão nesta aba também não grava (quem grava é o fluxo verificado)", async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "u1" } } } });
    const { desmontar } = montar(<Confirmado next="/" />);
    await assentar();
    expect(document.cookie).not.toContain("ultimo_metodo_login=");
    desmontar();
  });

  it("não sobrescreve um selo correto já gravado", async () => {
    document.cookie = "ultimo_metodo_login=google; path=/";
    auth.getSession.mockResolvedValue({ data: { session: null } });
    const { desmontar } = montar(<Confirmado next="/" />);
    await assentar();
    expect(document.cookie).toContain("ultimo_metodo_login=google");
    desmontar();
  });
});
