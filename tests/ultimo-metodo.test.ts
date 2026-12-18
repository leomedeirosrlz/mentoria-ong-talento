// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import {
  gravarUltimoMetodoClient,
  lerUltimoMetodoClient,
  metodoDoCookie,
  metodoValido,
  serializarUltimoMetodo,
  ULTIMO_METODO_COOKIE,
  ULTIMO_METODO_MAX_AGE,
} from "@/lib/ultimo-metodo";

afterEach(() => {
  document.cookie = `${ULTIMO_METODO_COOKIE}=; path=/; max-age=0`;
});

describe("ultimo-metodo — cookie do selo 'Usado por último'", () => {
  it("metodoValido aceita só os três métodos (fora do enum = ausente)", () => {
    expect(metodoValido("google")).toBe("google");
    expect(metodoValido("senha")).toBe("senha");
    expect(metodoValido("link")).toBe("link");
    expect(metodoValido("google:123")).toBeNull();
    expect(metodoValido("GOOGLE")).toBeNull();
    expect(metodoValido("pessoa@x.com")).toBeNull();
    expect(metodoValido("")).toBeNull();
    expect(metodoValido(null)).toBeNull();
  });

  it("parse da string de cookies acha o par certo e ignora lixo", () => {
    expect(metodoDoCookie("tema=claro; ultimo_metodo_login=senha; x=1")).toBe("senha");
    expect(metodoDoCookie("ultimo_metodo_login=google")).toBe("google");
    expect(metodoDoCookie("xultimo_metodo_login=google")).toBeNull();
    expect(metodoDoCookie("ultimo_metodo_login=google%3A123")).toBeNull();
    expect(metodoDoCookie("ultimo_metodo_login=%E0%A4%A")).toBeNull();
    expect(metodoDoCookie("")).toBeNull();
    expect(metodoDoCookie(null)).toBeNull();
  });

  it("serializa só o método, path=/, samesite=lax, 1 ano; secure só em https", () => {
    expect(ULTIMO_METODO_MAX_AGE).toBe(31536000);
    const http = serializarUltimoMetodo("link", false);
    expect(http).toBe("ultimo_metodo_login=link; path=/; max-age=31536000; samesite=lax");
    expect(http).not.toMatch(/secure|httponly/i);
    expect(serializarUltimoMetodo("google", true)).toBe(
      "ultimo_metodo_login=google; path=/; max-age=31536000; samesite=lax; secure"
    );
  });

  it("grava e relê no document.cookie; apagar com max-age=0 volta a null", () => {
    expect(lerUltimoMetodoClient()).toBeNull();
    gravarUltimoMetodoClient("google");
    expect(lerUltimoMetodoClient()).toBe("google");
    gravarUltimoMetodoClient("senha");
    expect(lerUltimoMetodoClient()).toBe("senha");
    document.cookie = `${ULTIMO_METODO_COOKIE}=; path=/; max-age=0`;
    expect(lerUltimoMetodoClient()).toBeNull();
  });

  it("nome fora dos prefixos varridos no logout (sb-*, demo_*)", () => {
    expect(ULTIMO_METODO_COOKIE.startsWith("sb-")).toBe(false);
    expect(ULTIMO_METODO_COOKIE.startsWith("demo_")).toBe(false);
  });
});
