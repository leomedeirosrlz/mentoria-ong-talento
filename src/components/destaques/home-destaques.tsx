import type { ReactNode } from "react";
import type { DadosIniciaisModalCadastro } from "@/components/cadastro-dinamico-modal";
import { BannerCarousel } from "@/components/destaques/banner-carousel";
import { HomeDestaquesCadastro } from "@/components/destaques/home-destaques-cadastro";
import {
  montarDestaques,
  type CampanhaDestaqueInput,
  type MontarDestaquesInput,
} from "@/lib/destaques";

/** Faixa de destaques das homes da equipe/coordenação (T016–T018 / Spec 035).
 *  Recebe `campanha?: ReactNode` como slot preparado para F6 sem acoplar a
 *  `src/components/campanha/**` e só monta o modal dinâmico quando há lacunas
 *  ou conferência pendente. */
export function HomeDestaques({
  campanha,
  campanhaMeta,
  dadosCadastroDinamico,
  ...input
}: Omit<MontarDestaquesInput, "campanha"> & {
  campanha?: ReactNode;
  campanhaMeta?: CampanhaDestaqueInput | null;
  dadosCadastroDinamico?: DadosIniciaisModalCadastro | null;
}) {
  const resultado = montarDestaques({
    ...input,
    campanha: campanhaMeta ?? (campanha ? { ativa: true } : undefined),
  });

  if (resultado.itens.length === 0) return null;

  const temModalCadastro = Boolean(
    input.cadastroDinamico &&
      dadosCadastroDinamico &&
      (input.cadastroDinamico.lacunas.length > 0 ||
        input.cadastroDinamico.precisaConfirmar)
  );

  if (temModalCadastro) {
    return (
      <HomeDestaquesCadastro
        itens={resultado.itens}
        campanha={campanha}
        superficie={input.superficie}
        cadastroDinamico={input.cadastroDinamico}
        dadosCadastroDinamico={dadosCadastroDinamico}
        perfilHref={input.superficie === "jovem" ? "/jovem/perfil" : "/perfil"}
      />
    );
  }

  return (
    <BannerCarousel
      itens={resultado.itens}
      campanha={campanha}
      superficie={input.superficie}
    />
  );
}
