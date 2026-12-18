import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  class WebPushError extends Error {
    statusCode: number;
    constructor(msg: string, statusCode: number) {
      super(msg);
      this.name = "WebPushError";
      this.statusCode = statusCode;
    }
  }
  return {
    WebPushError,
    sendNotification: vi.fn(),
    select: vi.fn(),
    del: vi.fn(),
    from: vi.fn(),
  };
});

vi.mock("web-push", () => ({
  sendNotification: m.sendNotification,
  WebPushError: m.WebPushError,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: m.from }),
}));

import { despachar, enviarPushDasNotificacoes, inscricaoMorta, vapidDoAmbiente } from "@/lib/push/enviar";

const VAPID = { subject: "mailto:x@y.z", publicKey: "pub", privateKey: "priv" };
const ins = (n: number) => ({ endpoint: `https://push.example/${n}`, p256dh: `p${n}`, auth: `a${n}` });

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  m.from.mockImplementation(() => ({
    select: () => ({ in: m.select }),
    delete: () => ({ in: m.del }),
  }));
  m.del.mockResolvedValue({ error: null });
});

describe("vapidDoAmbiente", () => {
  it("sem par completo o push fica desligado", () => {
    expect(vapidDoAmbiente({} as NodeJS.ProcessEnv)).toBeNull();
    expect(vapidDoAmbiente({ VAPID_PRIVATE_KEY: "x" } as unknown as NodeJS.ProcessEnv)).toBeNull();
  });
  it("usa a pública do NEXT_PUBLIC_ e subject padrão", () => {
    expect(
      vapidDoAmbiente({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv" } as unknown as NodeJS.ProcessEnv)
    ).toEqual({ subject: "mailto:mentoria@realiza.vc", publicKey: "pub", privateKey: "priv" });
  });
});

describe("despachar — envio e poda de inscrição morta", () => {
  it("404/410 viram endpoints mortos; 500 só loga sem endpoint", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.sendNotification
      .mockResolvedValueOnce({ statusCode: 201 })
      .mockRejectedValueOnce(new m.WebPushError("Gone", 410))
      .mockRejectedValueOnce(new m.WebPushError("Not found", 404))
      .mockRejectedValueOnce(new m.WebPushError("Server", 500));

    const mortos = await despachar([ins(1), ins(2), ins(3), ins(4)], { title: "t", body: "b", url: "/", tag: "notif-1" }, VAPID);

    expect(mortos).toEqual(["https://push.example/2", "https://push.example/3"]);
    expect(m.sendNotification).toHaveBeenCalledTimes(4);
    const [sub, corpo, opcoes] = m.sendNotification.mock.calls[0];
    expect(sub).toEqual({ endpoint: "https://push.example/1", keys: { p256dh: "p1", auth: "a1" } });
    expect(JSON.parse(corpo)).toEqual({ title: "t", body: "b", url: "/", tag: "notif-1" });
    expect(opcoes).toMatchObject({ vapidDetails: VAPID, TTL: 86400, urgency: "normal", topic: "notif-1" });
    expect(log).toHaveBeenCalledWith("push: falha no envio", { provedor: "push.example", status: 500 });
    expect(JSON.stringify(log.mock.calls)).not.toContain("/4");
    log.mockRestore();
  });

  it("inscricaoMorta reconhece statusCode mesmo sem a classe", () => {
    expect(inscricaoMorta({ statusCode: 410 })).toBe(true);
    expect(inscricaoMorta({ statusCode: 429 })).toBe(false);
    expect(inscricaoMorta(null)).toBe(false);
  });
});

describe("enviarPushDasNotificacoes — fan-out a partir das notificações", () => {
  it("sem VAPID não toca no banco nem no provedor", async () => {
    await enviarPushDasNotificacoes([{ profile_id: "p1", tipo: "comunicado", titulo: "Oi" }]);
    expect(m.from).not.toHaveBeenCalled();
    expect(m.sendNotification).not.toHaveBeenCalled();
  });

  it("envia pra cada inscrição do destinatário e apaga as mortas", async () => {
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    m.select.mockResolvedValue({
      data: [
        { user_id: "p1", ...ins(1) },
        { user_id: "p1", ...ins(2) },
        { user_id: "p2", ...ins(3) },
      ],
      error: null,
    });
    m.sendNotification.mockImplementation(async (s: { endpoint: string }) => {
      if (s.endpoint.endsWith("/2")) throw new m.WebPushError("Gone", 410);
      return { statusCode: 201 };
    });

    await enviarPushDasNotificacoes([
      { id: "n1", profile_id: "p1", tipo: "comunicado", titulo: "Comunicado", href: "/avisos" },
    ]);

    expect(m.select).toHaveBeenCalledWith("user_id", ["p1"]);
    // só as do destinatário p1 — a inscrição do p2 não recebe
    expect(m.sendNotification).toHaveBeenCalledTimes(2);
    expect(m.del).toHaveBeenCalledWith("endpoint", ["https://push.example/2"]);
  });

  it("falha ao ler inscrições ou erro inesperado nunca lança", async () => {
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.select.mockResolvedValue({ data: null, error: { code: "XX000" } });
    await expect(
      enviarPushDasNotificacoes([{ profile_id: "p1", tipo: "x", titulo: "y" }])
    ).resolves.toBeUndefined();
    m.select.mockRejectedValue(new Error("boom"));
    await expect(
      enviarPushDasNotificacoes([{ profile_id: "p1", tipo: "x", titulo: "y" }])
    ).resolves.toBeUndefined();
    log.mockRestore();
  });
});
