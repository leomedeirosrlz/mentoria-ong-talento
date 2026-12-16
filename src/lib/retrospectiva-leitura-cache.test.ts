import { describe, expect, it, vi } from "vitest";

import type { CenaSpec } from "./retrospectiva-edicao-cenas";
import {
  CACHE_RETRO_TTL_PADRAO_MS,
  CacheRetrospectivaViva,
  chaveCacheRetrospectivaViva,
  comCacheLeituraRetrospectivaViva,
  limparCacheLeituraRetrospectivaViva,
} from "./retrospectiva-leitura-cache";

const cena = (texto: string) =>
  [{ tipo: "abertura", texto } as unknown as CenaSpec];

describe("CacheRetrospectivaViva", () => {
  it("hit/miss: primeira chamada carrega; segunda usa a composição em cache", async () => {
    const cache = new CacheRetrospectivaViva({ ttlMs: 60_000 });
    const valor = cena("viva");
    const carregar = vi.fn(async () => valor);

    await expect(cache.obter("leitor-1:jovem", carregar)).resolves.toBe(valor);
    await expect(cache.obter("leitor-1:jovem", carregar)).resolves.toBe(valor);

    expect(carregar).toHaveBeenCalledTimes(1);
    expect(CACHE_RETRO_TTL_PADRAO_MS).toBe(60_000);
  });

  it("isola leitores e papéis: chave leitorId:papel nunca compartilha entrada", async () => {
    const cache = new CacheRetrospectivaViva({ ttlMs: 60_000 });
    const valores = {
      aJovem: cena("a-jovem"),
      aMentor: cena("a-mentor"),
      bJovem: cena("b-jovem"),
    };
    const carregarA = vi.fn(async () => valores.aJovem);
    const carregarAMentor = vi.fn(async () => valores.aMentor);
    const carregarB = vi.fn(async () => valores.bJovem);

    expect(chaveCacheRetrospectivaViva("leitor-a", "jovem")).toBe("leitor-a:jovem");
    expect(chaveCacheRetrospectivaViva("leitor-a", "mentor")).toBe("leitor-a:mentor");

    await expect(
      cache.obter(chaveCacheRetrospectivaViva("leitor-a", "jovem"), carregarA),
    ).resolves.toBe(valores.aJovem);
    await expect(
      cache.obter(chaveCacheRetrospectivaViva("leitor-a", "mentor"), carregarAMentor),
    ).resolves.toBe(valores.aMentor);
    await expect(
      cache.obter(chaveCacheRetrospectivaViva("leitor-b", "jovem"), carregarB),
    ).resolves.toBe(valores.bJovem);

    expect(carregarA).toHaveBeenCalledTimes(1);
    expect(carregarAMentor).toHaveBeenCalledTimes(1);
    expect(carregarB).toHaveBeenCalledTimes(1);
  });

  it("expira pelo TTL: antes do prazo é hit; depois, carrega de novo", async () => {
    let agora = 1_000;
    const cache = new CacheRetrospectivaViva({
      ttlMs: 1_000,
      agora: () => agora,
    });
    const carregar = vi
      .fn<() => Promise<CenaSpec[] | null>>()
      .mockResolvedValueOnce(cena("v1"))
      .mockResolvedValueOnce(cena("v2"));

    expect(await cache.obter("leitor-1:jovem", carregar)).toEqual(cena("v1"));
    agora = 1_999;
    expect(await cache.obter("leitor-1:jovem", carregar)).toEqual(cena("v1"));
    expect(carregar).toHaveBeenCalledTimes(1);

    agora = 2_001;
    expect(await cache.obter("leitor-1:jovem", carregar)).toEqual(cena("v2"));
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it("ausência (null) não fica em cache: próxima visita tenta de novo", async () => {
    const cache = new CacheRetrospectivaViva({ ttlMs: 60_000 });
    const carregar = vi.fn(async () => null);

    expect(await cache.obter("leitor-1:jovem", carregar)).toBeNull();
    expect(await cache.obter("leitor-1:jovem", carregar)).toBeNull();

    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it("single-flight: chamadas concorrentes da mesma chave compartilham um único voo", async () => {
    const cache = new CacheRetrospectivaViva({ ttlMs: 60_000 });
    let resolver!: (valor: CenaSpec[] | null) => void;
    const carregar = vi.fn(
      () =>
        new Promise<CenaSpec[] | null>((resolve) => {
          resolver = resolve;
        }),
    );

    const p1 = cache.obter("leitor-1:mentor", carregar);
    const p2 = cache.obter("leitor-1:mentor", carregar);
    const p3 = cache.obter("leitor-1:mentor", carregar);
    expect(carregar).toHaveBeenCalledTimes(1);

    resolver(cena("unica"));
    await expect(Promise.all([p1, p2, p3])).resolves.toEqual([
      cena("unica"),
      cena("unica"),
      cena("unica"),
    ]);

    // Depois do voo, o resultado ficou em cache.
    await cache.obter("leitor-1:mentor", carregar);
    expect(carregar).toHaveBeenCalledTimes(1);
  });

  it("single-flight não prende falha: rejeição limpa o voo e a próxima tenta de novo", async () => {
    const cache = new CacheRetrospectivaViva({ ttlMs: 60_000 });
    const carregar = vi
      .fn<() => Promise<CenaSpec[] | null>>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(cena("recuperado"));

    const p1 = cache.obter("leitor-1:jovem", carregar);
    const p2 = cache.obter("leitor-1:jovem", carregar);
    await expect(p1).rejects.toThrow("boom");
    await expect(p2).rejects.toThrow("boom");
    expect(carregar).toHaveBeenCalledTimes(1);

    await expect(cache.obter("leitor-1:jovem", carregar)).resolves.toEqual(
      cena("recuperado"),
    );
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it("limite de entradas com eviction LRU: o mais antigo pouco usado sai primeiro", async () => {
    const cache = new CacheRetrospectivaViva({ ttlMs: 60_000, maxEntradas: 2 });
    let chamadasA = 0;
    let chamadasB = 0;
    let chamadasC = 0;
    const a = async () => {
      chamadasA += 1;
      return cena("a");
    };
    const b = async () => {
      chamadasB += 1;
      return cena("b");
    };
    const c = async () => {
      chamadasC += 1;
      return cena("c");
    };

    await cache.obter("A", a); // A recente
    await cache.obter("B", b); // B mais recente que A
    await cache.obter("A", a); // hit renova A; B vira o menos usado
    await cache.obter("C", c); // entra C, despeja B

    expect([chamadasA, chamadasB, chamadasC]).toEqual([1, 1, 1]);
    await cache.obter("A", a);
    expect(chamadasA).toBe(1);
    await cache.obter("B", b);
    expect(chamadasB).toBe(2);
  });
});

describe("comCacheLeituraRetrospectivaViva (atalho das páginas)", () => {
  it("sem identidade autenticada não usa cache", async () => {
    limparCacheLeituraRetrospectivaViva();
    const carregar = vi.fn(async () => cena("sem-id"));
    await comCacheLeituraRetrospectivaViva(null, "jovem", carregar);
    await comCacheLeituraRetrospectivaViva(undefined, "jovem", carregar);
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it("com identidade, cacheia por leitor+papel e aceita limpeza", async () => {
    limparCacheLeituraRetrospectivaViva();
    const carregar = vi.fn(async () => cena("ok"));
    await comCacheLeituraRetrospectivaViva("leitor-singleton", "mentor", carregar);
    await comCacheLeituraRetrospectivaViva("leitor-singleton", "mentor", carregar);
    expect(carregar).toHaveBeenCalledTimes(1);
    await comCacheLeituraRetrospectivaViva("leitor-singleton", "jovem", carregar);
    expect(carregar).toHaveBeenCalledTimes(2);
    limparCacheLeituraRetrospectivaViva();
    await comCacheLeituraRetrospectivaViva("leitor-singleton", "mentor", carregar);
    expect(carregar).toHaveBeenCalledTimes(3);
  });
});
