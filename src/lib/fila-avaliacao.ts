/** O encontro com o mentor vem antes das sessões de especialista; dentro de
 *  cada um, o mais recente primeiro. */
export function filaDeAvaliacao<
  T extends { trilha: string; realizado_em: string | null },
>(pendentes: readonly T[]): T[] {
  const instante = (a: T) => Date.parse(a.realizado_em ?? "") || 0;
  return [...pendentes].sort(
    (a, b) =>
      Number(a.trilha === "especialista") - Number(b.trilha === "especialista") ||
      instante(b) - instante(a)
  );
}
