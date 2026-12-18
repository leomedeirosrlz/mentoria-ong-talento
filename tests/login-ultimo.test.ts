// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import {
  gravarUltimoMetodoClient,
  lerUltimoMetodoClient,
  LOGIN_ULTIMO_COOKIE,
  LOGIN_ULTIMO_MAX_AGE,
  metodoDoCookie,
  metodoLoginValido,
  serializarCookieUltimo,
} from "@/lib/login-ultimo";

afterEach(() => {
  document.cookie = `${LOGIN_ULTIMO_COOKIE}=; Path=/; Max-Age=0`;
});

describe("login-ultimo — cookie do selo 'Usado por último'", () => {
  it("só aceita os três métodos conhecidos", () => {
    expect(metodoLoginValido("google")).toBe("google");
    expect(metodoLoginValido("senha")).toBe("senha");
    expect(metodoLoginValido("link")).toBe("link");
    expect(metodoLoginValido("GOOGLE")).toBeNull();
    expect(metodoLoginValido("pessoa@x.com")).toBeNull();
    expect(metodoLoginValido("")).toBeNull();
    expect(metodoLoginValido(null)).toBeNull();
  });

  it("parse da string de cookies acha o par certo e ignora lixo", () => {
    expect(metodoDoCookie("tema=claro; login_ultimo=senha; x=1")).toBe("senha");
    expect(metodoDoCookie("login_ultimo=google")).toBe("google");
    expect(metodoDoCookie("xlogin_ultimo=google")).toBeNull();
    expect(metodoDoCookie("login_ultimo=algo")).toBeNull();
    expect(metodoDoCookie("login_ultimo=%E0%A4%A")).toBeNull();
    expect(metodoDoCookie("")).toBeNull();
    expect(metodoDoCookie(null)).toBeNull();
  });

  it("serializa só o método, Path=/, SameSite=Lax, 180 dias; Secure só em https", () => {
    expect(LOGIN_ULTIMO_MAX_AGE).toBe(15552000);
    const http = serializarCookieUltimo("link", false);
    expect(http).toBe("login_ultimo=link; Path=/; Max-Age=15552000; SameSite=Lax");
    expect(http).not.toMatch(/secure/i);
    expect(serializarCookieUltimo("google", true)).toBe(
      "login_ultimo=google; Path=/; Max-Age=15552000; SameSite=Lax; Secure"
    );
  });

  it("grava e lê no document.cookie (http local continua funcionando)", () => {
    expect(lerUltimoMetodoClient()).toBeNull();
    gravarUltimoMetodoClient("senha");
    expect(document.cookie).toContain("login_ultimo=senha");
    expect(lerUltimoMetodoClient()).toBe("senha");
    gravarUltimoMetodoClient("google");
    expect(lerUltimoMetodoClient()).toBe("google");
  });

  it("não usa prefixo sb- (o middleware varre só esses ao limpar sessão)", () => {
    expect(LOGIN_ULTIMO_COOKIE.startsWith("sb-")).toBe(false);
  });
});
