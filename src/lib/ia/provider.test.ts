import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chamarModelo } from "./provider";

/** Resposta chat.completions mínima e válida. */
const respostaOk = (texto = "oi") =>
  new Response(
    JSON.stringify({
      choices: [
        { message: { role: "assistant", content: texto }, finish_reason: "stop" },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );

describe("cadeia de fallback do provider", () => {
  const envBackup: Record<string, string | undefined> = {};
  beforeEach(() => {
    for (const k of ["IA_API_BASE", "IA_API_KEY", "IA_MODEL"]) {
      envBackup[k] = process.env[k];
    }
    process.env.IA_API_BASE = "https://provider.test/v1";
    process.env.IA_API_KEY = "test-key";
    process.env.IA_MODEL = "modelo-env";
  });
  afterEach(() => {
    for (const k of Object.keys(envBackup)) {
      if (envBackup[k] === undefined) delete process.env[k];
      else process.env[k] = envBackup[k];
    }
    vi.unstubAllGlobals();
  });

  it("410 ModelDeprecated no primário avança pro fallback", async () => {
    const corpo410 = JSON.stringify({
      error: {
        code: "ModelDeprecated",
        message: "Model beam-free has been deprecated. Use beam-contributor instead.",
      },
    });
    const chamadas: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: unknown, init?: { body?: string }) => {
        chamadas.push(JSON.parse(init?.body ?? "{}").model);
        return chamadas.length === 1
          ? new Response(corpo410, { status: 410 })
          : respostaOk();
      })
    );
    const r = await chamarModelo([{ role: "user", content: "oi" }], undefined, {
      modelo: "beam-free",
      fallbacks: ["beam-contributor"],
    });
    expect(r.ok).toBe(true);
    expect(chamadas).toEqual(["beam-free", "beam-contributor"]);
    if (r.ok) expect(r.modelo).toBe("beam-contributor");
  }, 15000);

  it("400 genérico (payload nosso) NÃO avança a cadeia", async () => {
    const chamadas: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: unknown, init?: { body?: string }) => {
        chamadas.push(JSON.parse(init?.body ?? "{}").model);
        return new Response('{"error":"invalid payload shape"}', { status: 400 });
      })
    );
    const r = await chamarModelo([{ role: "user", content: "oi" }], undefined, {
      modelo: "beam-free",
      fallbacks: ["beam-contributor"],
    });
    expect(r.ok).toBe(false);
    expect(chamadas).toEqual(["beam-free"]);
    if (!r.ok) expect(r.dormindo).toBeFalsy();
  }, 15000);

  it("410 no último da cadeia termina dormindo (falha do provider, não nossa)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response('{"error":{"code":"ModelDeprecated"}}', { status: 410 }))
    );
    const r = await chamarModelo([{ role: "user", content: "oi" }], undefined, {
      modelo: "beam-free",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.dormindo).toBe(true);
  }, 15000);
});
