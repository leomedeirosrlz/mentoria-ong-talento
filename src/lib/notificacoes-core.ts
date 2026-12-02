// Regra pura do sino: badge é chegada depois da última abertura, enquanto
// lida_em segue sendo memória de clique item a item. Fica fora de Next e
// Supabase para ser testada e espelhada pela demo.

type Iso = string;

function ms(valor: Iso | null | undefined): number | null {
  if (!valor) return null;
  const t = Date.parse(valor);
  return Number.isFinite(t) ? t : null;
}

/** A régua do servidor: só reconhece o item efetivamente carregado
 *  (`vistoAteEm`), nunca `now()` cego; faz clamp no agora e nunca regride a
 *  baseline já persistida. Painel vazio não cria baseline — não houve leva
 *  vista para reconhecer. */
export function baselineMonotonica({
  atual,
  vistoAteEm,
  agora,
}: {
  atual: Iso | null;
  vistoAteEm: Iso | null;
  agora: Iso;
}): Iso | null {
  const visto = ms(vistoAteEm);
  const limite = ms(agora);
  if (visto == null || limite == null) return atual ?? null;
  const candidata = Math.min(visto, limite);
  const anterior = ms(atual);
  const efetiva = anterior == null ? candidata : Math.max(anterior, candidata);
  return new Date(efetiva).toISOString();
}

export function contarChegadasDepois(
  createdAts: readonly Iso[],
  baselineEm: Iso | null
): number {
  const base = ms(baselineEm);
  if (base == null) return 0;
  return createdAts.reduce((total, criada) => {
    const t = ms(criada);
    return total + (t != null && t > base ? 1 : 0);
  }, 0);
}

/** Sem baseline persistida vale o comportamento legado até a primeira
 *  abertura com itens; depois disso a contagem é por chegada, não por lida. */
export function contagemBadge({
  baselineEm,
  naoLidas,
  createdAts,
}: {
  baselineEm: Iso | null;
  naoLidas: number;
  createdAts: readonly Iso[];
}): number {
  return baselineEm == null ? naoLidas : contarChegadasDepois(createdAts, baselineEm);
}
