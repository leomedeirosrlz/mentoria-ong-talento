import type { ReactNode } from "react";
import { BannerCarousel } from "@/components/destaques/banner-carousel";
import {
  montarDestaques,
  type CampanhaDestaqueInput,
  type MontarDestaquesInput,
} from "@/lib/destaques";

/** Faixa de destaques das homes da equipe/coordenação (T016–T018).
 *  Recebe `campanha?: ReactNode` como slot preparado para F6 sem acoplar a
 *  `src/components/campanha/**`. */
export function HomeDestaques({
  campanha,
  campanhaMeta,
  ...input
}: Omit<MontarDestaquesInput, "campanha"> & {
  campanha?: ReactNode;
  campanhaMeta?: CampanhaDestaqueInput | null;
}) {
  const resultado = montarDestaques({
    ...input,
    campanha: campanhaMeta ?? (campanha ? { ativa: true } : undefined),
  });

  if (resultado.itens.length === 0) return null;

  return (
    <BannerCarousel
      itens={resultado.itens}
      campanha={campanha}
      superficie={input.superficie}
    />
  );
}
