// Microcopy do card "Regularizar pendências" da Liza (direção de design
// v2, §2.3 e §3). Mora aqui, separada do card e do contrato, pra auditoria
// de copy/hierarquia ajustar texto sem tocar integração, gate ou payload.
// Regras fixas: pt-BR, sem travessão, nunca a palavra "anistia", nunca
// texto livre de regularização anterior.

export const COPY_REGULARIZACAO = {
  eyebrow: "Deixa em dia",
  titulo: "Regularizar pendências",
  explicacao: "Cobre a pendência por resumo, sem criar encontro retroativo.",
  ctaUnica: "Regularizar agora",
  ctaLinha: "Regularizar",
  rodape: "Ver campanha",
} as const;

const plural = (n: number, um: string, varios: string) =>
  `${n} ${n === 1 ? um : varios}`;

/** "1 passo" / "3 passos" */
export const passosTexto = (n: number): string => plural(n, "passo", "passos");

/** Meta do cabeçalho: 1 dupla → "{n} passo(s)"; várias →
 *  "{totalPassos} passos em {n} duplas". */
export function metaRegularizacao(totalPassos: number, totalDuplas: number): string {
  return totalDuplas > 1
    ? `${passosTexto(totalPassos)} em ${totalDuplas} duplas`
    : passosTexto(totalPassos);
}

/** [6] → "6º"; [5, 6] → "5º e 6º"; [3, 4, 6] → "3º, 4º e 6º" */
export function ordinaisTexto(passos: readonly number[]): string {
  const o = passos.map((n) => `${n}º`);
  if (o.length <= 1) return o[0] ?? "";
  return `${o.slice(0, -1).join(", ")} e ${o[o.length - 1]}`;
}

/** Linha de passos da dupla única: "6º encontro" / "3º, 4º e 6º encontros" */
export function linhaPassos(passos: readonly number[]): string {
  return `${ordinaisTexto(passos)} ${passos.length === 1 ? "encontro" : "encontros"}`;
}

/** Contagem da linha na lista de várias duplas: "2 passos · 5º e 6º" */
export function contagemLinha(passos: readonly number[]): string {
  return `${passosTexto(passos.length)} · ${ordinaisTexto(passos)}`;
}

/** Contexto "{mentorado} · {turma}"; sem turma, só o nome. */
export function contextoDupla(mentorado: string | null, turma: string | null): string {
  const nome = mentorado?.trim() || "Sua dupla";
  return turma?.trim() ? `${nome} · ${turma.trim()}` : nome;
}

/** Truncado honesto da lista: "Mais 1 dupla na campanha." */
export const maisDuplasTexto = (n: number): string =>
  `Mais ${n === 1 ? "1 dupla" : `${n} duplas`} na campanha.`;

/** Nome acessível do CTA da linha — "Regularizar" sozinho repetido numa
 *  lista não diz de quem é (WCAG 2.4.4). */
export const rotuloAcessivelLinha = (mentorado: string | null): string =>
  `${COPY_REGULARIZACAO.ctaLinha} pendências de ${mentorado?.trim() || "sua dupla"}`;
