import { describe, expect, it } from "vitest";
import {
  chaveVapidParaBytes,
  CORPO_MAX,
  montarPayloadPush,
  rotuloAparelho,
  TITULO_MAX,
  urlInternaPush,
  validarInscricao,
} from "@/lib/push/payload";

const P256 = "B" + "A".repeat(86); // 87 chars base64url = 65 bytes
const AUTH = "A".repeat(22); // 16 bytes

describe("montarPayloadPush — notificação in-app → payload do push", () => {
  it("texto curto pelo tipo, url interna e tag pelo id", () => {
    expect(
      montarPayloadPush({
        id: "n-1",
        tipo: "dupla_formada",
        titulo: "Nova dupla formada",
        corpo: "Você foi pareado com Ana.",
        href: "/duplas/abc",
      })
    ).toEqual({
      title: "Nova dupla formada",
      body: "Toque para ver os detalhes.",
      url: "/duplas/abc",
      tag: "notif-n-1",
    });
  });

  it("sem id agrupa pelo tipo; sem corpo/href cai em vazio e raiz", () => {
    expect(montarPayloadPush({ tipo: "comunicado", titulo: "Aviso" })).toEqual({
      title: "Aviso",
      body: "",
      url: "/",
      tag: "notif-comunicado",
    });
  });

  it("corta título e corpo longos (tela bloqueada)", () => {
    const p = montarPayloadPush({ tipo: "comunicado", titulo: "a".repeat(500), corpo: "b ".repeat(800) });
    expect(p.title.length).toBeLessThanOrEqual(TITULO_MAX);
    expect(p.title.endsWith("…")).toBe(true);
    expect(p.body.length).toBeLessThanOrEqual(CORPO_MAX);
    expect(new TextEncoder().encode(JSON.stringify(p)).length).toBeLessThan(3000);
  });

  it("título vazio vira o nome do app", () => {
    expect(montarPayloadPush({ tipo: "comunicado", titulo: "   " }).title).toBe("Realiza.vc");
  });

  it("fora do aviso geral, o texto gravado não vai para a tela bloqueada", () => {
    for (const tipo of ["lembrete", "apoio_jovem", "chamado_aberto", "tipo_novo"]) {
      const p = montarPayloadPush({ tipo, titulo: "Texto livre", corpo: "Detalhe livre" });
      expect(`${p.title} ${p.body}`).not.toMatch(/livre|undefined|null/);
      expect(p.body).not.toBe("");
    }
  });
});

describe("urlInternaPush — o clique nunca sai da origem", () => {
  it.each([
    ["/agenda", "/agenda"],
    ["/duplas/1?aba=plano#x", "/duplas/1?aba=plano#x"],
    ["//evil.com", "/"],
    ["/\\evil.com", "/"],
    ["https://evil.com", "/"],
    ["javascript:alert(1)", "/"],
    ["/\t/evil.com", "/"],
    ["", "/"],
    [null, "/"],
  ])("%s → %s", (href, esperado) => {
    expect(urlInternaPush(href as string | null)).toBe(esperado);
  });
});

describe("validarInscricao — corpo da rota de inscrição", () => {
  it("aceita o toJSON() de uma PushSubscription real", () => {
    const v = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", expirationTime: null, keys: { p256dh: P256, auth: AUTH } };
    expect(validarInscricao(v)).toEqual({ endpoint: v.endpoint, keys: { p256dh: P256, auth: AUTH } });
  });

  it.each([
    ["sem corpo", null],
    ["endpoint http", { endpoint: "http://x.test/a", keys: { p256dh: P256, auth: AUTH } }],
    ["endpoint inválido", { endpoint: "nada", keys: { p256dh: P256, auth: AUTH } }],
    ["sem keys", { endpoint: "https://x.test/a" }],
    ["p256dh curto", { endpoint: "https://x.test/a", keys: { p256dh: "abc", auth: AUTH } }],
    ["auth com lixo", { endpoint: "https://x.test/a", keys: { p256dh: P256, auth: "a b c d e f g h i j" } }],
    ["endpoint gigante", { endpoint: "https://x.test/" + "a".repeat(3000), keys: { p256dh: P256, auth: AUTH } }],
  ])("recusa %s", (_, v) => {
    expect(validarInscricao(v)).toBeNull();
  });
});

describe("rotuloAparelho — minimização do user-agent", () => {
  it("guarda só navegador e sistema", () => {
    expect(
      rotuloAparelho(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"
      )
    ).toBe("Chrome · Android");
    expect(
      rotuloAparelho(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
      )
    ).toBe("Safari · iOS");
    expect(rotuloAparelho("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe(
      "Firefox · Windows"
    );
    expect(rotuloAparelho(null)).toBeNull();
  });
});

describe("chaveVapidParaBytes — applicationServerKey", () => {
  it("decodifica base64url sem padding", () => {
    expect([...chaveVapidParaBytes("AQID_-8")]).toEqual([1, 2, 3, 255, 239]);
  });
});
