// Cache curto da leitura viva agregada (páginas /minha-retrospectiva e
// Materiais). Só a composição já montada entra aqui, por leitor + papel;
// o lote/job e qualquer geração continuam lendo direto da fonte (fresh).
// Em memória por processo, com LRU simples, TTL curto e single-flight.
// Ausência de publicada NÃO é cacheada: o wrapper só guarda resultado não
// nulo devolvido depois de `lerPublicadaDoLeitor` confirmar a publicação.

import type { CenaSpec } from "./retrospectiva-edicao-cenas";

export const CACHE_RETRO_TTL_PADRAO_MS = 60_000;
export const CACHE_RETRO_MAX_PADRAO = 200;

function ambienteInteiro(nome: string, padrao: number): number {
  const bruto = process.env[nome];
  if (bruto == null || bruto.trim() === "") return padrao;
  const n = Number(bruto);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : padrao;
}

/** Chave estrita: um leitor autenticado e um papel nunca compartilham
 *  entrada com outro leitor/papel. */
export function chaveCacheRetrospectivaViva(
  leitorId: string,
  papel: "jovem" | "mentor",
): string {
  return `${leitorId}:${papel}`;
}

type EntradaCache = { valor: CenaSpec[]; expiraEm: number };

export class CacheRetrospectivaViva {
  private readonly entradas = new Map<string, EntradaCache>();
  private readonly emVoo = new Map<string, Promise<CenaSpec[] | null>>();
  private readonly ttlMs: number;
  private readonly maxEntradas: number;
  private readonly agora: () => number;

  constructor(opcoes: {
    ttlMs?: number;
    maxEntradas?: number;
    agora?: () => number;
  } = {}) {
    this.ttlMs = opcoes.ttlMs ?? CACHE_RETRO_TTL_PADRAO_MS;
    this.maxEntradas = opcoes.maxEntradas ?? CACHE_RETRO_MAX_PADRAO;
    this.agora = opcoes.agora ?? (() => Date.now());
  }

  /** Devolve o valor em cache (hit), ou executa `carregar` uma única vez
   *  por chave enquanto há voo. Só valor não-nulo é guardado; falha/ausência
   *  não fica presa e uma chamada seguinte tenta de novo. */
  obter(
    chave: string,
    carregar: () => Promise<CenaSpec[] | null>,
  ): Promise<CenaSpec[] | null> {
    const hit = this.entradas.get(chave);
    if (hit) {
      if (hit.expiraEm > this.agora()) {
        // renova a posição LRU
        this.entradas.delete(chave);
        this.entradas.set(chave, hit);
        return Promise.resolve(hit.valor);
      }
      this.entradas.delete(chave);
    }

    const pendente = this.emVoo.get(chave);
    if (pendente) return pendente;

    const promessa = (async () => {
      try {
        const valor = await carregar();
        if (valor !== null) this.guardar(chave, valor);
        return valor;
      } finally {
        this.emVoo.delete(chave);
      }
    })();
    this.emVoo.set(chave, promessa);
    return promessa;
  }

  private guardar(chave: string, valor: CenaSpec[]): void {
    if (this.maxEntradas <= 0) return;
    this.entradas.delete(chave);
    this.entradas.set(chave, {
      valor,
      expiraEm: this.agora() + this.ttlMs,
    });
    while (this.entradas.size > this.maxEntradas) {
      const maisAntiga = this.entradas.keys().next().value;
      if (maisAntiga === undefined) break;
      this.entradas.delete(maisAntiga);
    }
  }

  /** Invalidação por chave ou total (útil em testes e em chamadas futuras
   *  de publicação/rejeição). */
  limpar(chave?: string): void {
    if (chave !== undefined) {
      this.entradas.delete(chave);
      return;
    }
    this.entradas.clear();
    this.emVoo.clear();
  }
}

const cacheDoProcesso = new CacheRetrospectivaViva({
  ttlMs: ambienteInteiro(
    "RETROSPECTIVA_VIVA_CACHE_TTL_MS",
    CACHE_RETRO_TTL_PADRAO_MS,
  ),
  maxEntradas: ambienteInteiro(
    "RETROSPECTIVA_VIVA_CACHE_MAX",
    CACHE_RETRO_MAX_PADRAO,
  ),
});

/** Atalho da leitura das páginas. Sem identidade autenticada não há chave
 *  estável: cai direto no carregador, sem cachear. */
export function comCacheLeituraRetrospectivaViva(
  leitorId: string | null | undefined,
  papel: "jovem" | "mentor",
  carregar: () => Promise<CenaSpec[] | null>,
): Promise<CenaSpec[] | null> {
  if (!leitorId) return carregar();
  return cacheDoProcesso.obter(
    chaveCacheRetrospectivaViva(leitorId, papel),
    carregar,
  );
}

export function limparCacheLeituraRetrospectivaViva(): void {
  cacheDoProcesso.limpar();
}
