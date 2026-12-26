/** Célula dos mapas de cor: a mesma rampa de lima sobre o card nos três.
 *  10% garante que o menor valor já leia como presença; 95% deixa respiro. */
const mistura = (fracao: number) =>
  Math.round(10 + Math.min(1, Math.max(0, fracao)) * 85);

export const fundoLima = (fracao: number) =>
  `color-mix(in oklab, var(--brand-lime) ${mistura(fracao)}%, var(--card))`;

/** No tema escuro o meio da rampa é um verde médio, onde nem o texto do tema
 *  nem a tinta da marca chegam a 4,5:1: branco puro até 59% e tinta quase
 *  preta daí em diante são o par que fecha. */
export const textoSobreLima = (fracao: number) =>
  mistura(fracao) >= 60
    ? "text-[color-mix(in_oklab,var(--brand-ink),black_70%)]"
    : "text-foreground dark:text-white";
