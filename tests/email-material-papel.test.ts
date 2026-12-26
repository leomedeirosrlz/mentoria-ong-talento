import { beforeEach, describe, expect, it, vi } from "vitest";

const enviar = vi.fn(async ({ para }: { para: string[]; html: string }) => ({
  enviados: para.length,
  falhas: [] as string[],
}));

vi.mock("@/lib/email", async (original) => ({
  ...(await original<typeof import("@/lib/email")>()),
  enviarEmailsLote: (a: { para: string[]; html: string }) => enviar(a),
}));

import { dispararMaterialEmail } from "@/lib/actions-email";

function supabaseFalso() {
  const logs: Record<string, unknown>[] = [];
  const respostas: Record<string, unknown> = {
    profiles: {
      data: [
        { id: "p-mentor", role: "mentor_dpp" },
        { id: "p-jovem", role: "mentorado" },
      ],
    },
    profiles_contato: {
      data: [
        { id: "p-mentor", email: "mentor@x.test" },
        { id: "p-jovem", email: "jovem@x.test" },
      ],
    },
  };
  const from = (tabela: string) => {
    const b: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "not"]) b[m] = () => b;
    b.insert = async (row: Record<string, unknown>) => {
      logs.push(row);
      return { error: null };
    };
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve(respostas[tabela]).then(ok);
    return b;
  };
  return {
    client: { from } as unknown as Parameters<typeof dispararMaterialEmail>[0]["supabase"],
    logs,
  };
}

describe("e-mail de material: o botão abre a tela do papel de quem recebe", () => {
  beforeEach(() => {
    enviar.mockClear();
  });

  it.each([
    [{ url: null, path: null }, "/materiais"],
    [{ url: null, path: "doc:guia" }, "/materiais/documento/guia"],
  ])("%o", async (origem, caminho) => {
    const { client, logs } = supabaseFalso();
    await dispararMaterialEmail({
      supabase: client,
      material: { id: "m1", titulo: "Guia", descricao: null, tipo: "guia", ...origem },
      audiencias: ["todos"],
      autorId: "coord",
    });
    const botao = (email: string) =>
      enviar.mock.calls
        .find(([a]) => a.para.includes(email))![0]
        .html.match(/<a href="([^"]+)" target="_blank"/)![1];
    expect(new URL(botao("mentor@x.test")).pathname).toBe(caminho);
    expect(new URL(botao("jovem@x.test")).pathname).toBe(`/jovem${caminho}`);
    expect(enviar.mock.calls.flatMap(([a]) => a.para).sort()).toEqual([
      "jovem@x.test",
      "mentor@x.test",
    ]);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ destinatarios: 2, enviados: 2 });
  });
});
