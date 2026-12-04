"use client";

import { useState, type ReactNode } from "react";
import {
  CadastroDinamicoModal,
  type DadosIniciaisModalCadastro,
} from "@/components/cadastro-dinamico-modal";
import { BannerCarousel } from "@/components/destaques/banner-carousel";
import type { ResumoCadastroDinamico } from "@/lib/cadastro-lacunas";
import type {
  DestaqueAcaoId,
  DestaqueItem,
  SuperficieDestaques,
} from "@/lib/destaques";

/** Encapsula o carrossel de destaques com o modal dinâmico de cadastro.
 *  Quando não há lacunas nem conferência pendente, o modal não é montado. */
export function HomeDestaquesCadastro({
  itens,
  campanha,
  superficie = "equipe",
  cadastroDinamico,
  dadosCadastroDinamico,
  perfilHref,
}: {
  itens: DestaqueItem[];
  campanha?: ReactNode;
  superficie?: SuperficieDestaques;
  cadastroDinamico?: ResumoCadastroDinamico | null;
  dadosCadastroDinamico?: DadosIniciaisModalCadastro | null;
  perfilHref?: "/perfil" | "/jovem/perfil";
}) {
  const [open, setOpen] = useState(false);
  // Incrementa a cada abertura para sincronizar o estado interno do modal com
  // props atualizadas pós-router.refresh() sem cortar a animação de saída.
  const [aberturaId, setAberturaId] = useState(0);

  const temModal = Boolean(
    cadastroDinamico &&
      dadosCadastroDinamico &&
      (cadastroDinamico.lacunas.length > 0 || cadastroDinamico.precisaConfirmar)
  );

  const handleAcaoCard = temModal
    ? (acaoId: DestaqueAcaoId) => {
        if (acaoId === "abrir_modal_cadastro") {
          setAberturaId((n) => n + 1);
          setOpen(true);
        }
      }
    : undefined;

  return (
    <>
      <BannerCarousel
        itens={itens}
        campanha={campanha}
        superficie={superficie}
        onAcaoCard={handleAcaoCard}
      />
      {temModal && cadastroDinamico && dadosCadastroDinamico && (
        <CadastroDinamicoModal
          key={aberturaId}
          open={open}
          onOpenChange={setOpen}
          resumo={cadastroDinamico}
          dadosIniciais={dadosCadastroDinamico}
          perfilHref={
            perfilHref ??
            (superficie === "jovem" ? "/jovem/perfil" : "/perfil")
          }
        />
      )}
    </>
  );
}
