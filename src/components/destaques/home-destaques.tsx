import type { ReactNode } from "react";
import type { DadosIniciaisModalCadastro } from "@/components/cadastro-dinamico-modal";
import { BannerCarousel } from "@/components/destaques/banner-carousel";
import { HomeDestaquesCadastro } from "@/components/destaques/home-destaques-cadastro";
import type { ResumoCadastroDinamico } from "@/lib/cadastro-lacunas";
import {
  montarDestaques,
  type CampanhaDestaqueInput,
  type MontarDestaquesInput,
} from "@/lib/destaques";

/** Remove `disponibilidade` do resumo usado pelo modal quando a campanha ativa
 *  absorve a coleta de horários, mantendo o ownership da Campanha 031. */
export function filtrarResumoCadastroPorCampanha(
  resumo: ResumoCadastroDinamico | null | undefined,
  absorveDisponibilidade: boolean
): ResumoCadastroDinamico | null {
  if (!resumo) return null;
  if (!absorveDisponibilidade) return resumo;
  const lacunas = resumo.lacunas.filter((l) => l.id !== "disponibilidade");
  const gruposParaConferir = resumo.gruposParaConferir.filter(
    (g) => g !== "disponibilidade"
  );
  return {
    ...resumo,
    lacunas,
    gruposParaConferir,
    precisaConfirmar:
      resumo.precisaConfirmar && gruposParaConferir.length > 0,
  };
}

/** Faixa de destaques das homes da equipe/coordenação (T016–T018 / Spec 035).
 *  Recebe `campanha?: ReactNode` como slot preparado para F6 sem acoplar a
 *  `src/components/campanha/**` e só monta o modal dinâmico quando há lacunas
 *  ou conferência pendente após a absorção da campanha. */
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
  const campanhaEfetiva =
    campanhaMeta ?? (campanha ? { ativa: true } : undefined);
  const campanhaAbsorveDisponibilidade = Boolean(
    campanhaEfetiva?.ativa &&
      input.superficie !== "coordenacao" &&
      campanhaEfetiva.absorveDisponibilidade
  );
  const resumoModal = filtrarResumoCadastroPorCampanha(
    input.cadastroDinamico,
    campanhaAbsorveDisponibilidade
  );

  const resultado = montarDestaques({
    ...input,
    cadastroDinamico: resumoModal,
    campanha: campanhaEfetiva,
  });

  if (resultado.itens.length === 0) return null;

  const temModalCadastro = Boolean(
    resumoModal &&
      dadosCadastroDinamico &&
      (resumoModal.lacunas.length > 0 || resumoModal.precisaConfirmar)
  );

  if (temModalCadastro && resumoModal) {
    return (
      <HomeDestaquesCadastro
        itens={resultado.itens}
        campanha={campanha}
        superficie={input.superficie}
        cadastroDinamico={resumoModal}
        dadosCadastroDinamico={dadosCadastroDinamico}
        campanhaAbsorveDisponibilidade={campanhaAbsorveDisponibilidade}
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
