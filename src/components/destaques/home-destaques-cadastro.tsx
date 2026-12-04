"use client";

import { useMemo, useState, type ReactNode } from "react";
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
  campanhaAbsorveDisponibilidade = false,
  perfilHref,
}: {
  itens: DestaqueItem[];
  campanha?: ReactNode;
  superficie?: SuperficieDestaques;
  cadastroDinamico?: ResumoCadastroDinamico | null;
  dadosCadastroDinamico?: DadosIniciaisModalCadastro | null;
  campanhaAbsorveDisponibilidade?: boolean;
  perfilHref?: "/perfil" | "/jovem/perfil";
}) {
  const [open, setOpen] = useState(false);
  // Incrementa a cada abertura para sincronizar o estado interno do modal com
  // props atualizadas pós-router.refresh() sem cortar a animação de saída.
  const [aberturaId, setAberturaId] = useState(0);

  // Guarda defensiva no client para manter o modal alinhado com a absorção de
  // disponibilidade mesmo quando chamado diretamente fora de HomeDestaques.
  const resumoEfetivo = useMemo<ResumoCadastroDinamico | null>(() => {
    if (!cadastroDinamico) return null;
    if (!campanhaAbsorveDisponibilidade || superficie === "coordenacao") {
      return cadastroDinamico;
    }
    const lacunas = cadastroDinamico.lacunas.filter(
      (l) => l.id !== "disponibilidade"
    );
    const gruposParaConferir = cadastroDinamico.gruposParaConferir.filter(
      (g) => g !== "disponibilidade"
    );
    return {
      ...cadastroDinamico,
      lacunas,
      gruposParaConferir,
      precisaConfirmar:
        cadastroDinamico.precisaConfirmar && gruposParaConferir.length > 0,
    };
  }, [cadastroDinamico, campanhaAbsorveDisponibilidade, superficie]);

  const temModal = Boolean(
    resumoEfetivo &&
      dadosCadastroDinamico &&
      (resumoEfetivo.lacunas.length > 0 || resumoEfetivo.precisaConfirmar)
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
      {temModal && resumoEfetivo && dadosCadastroDinamico && (
        <CadastroDinamicoModal
          key={aberturaId}
          open={open}
          onOpenChange={setOpen}
          resumo={resumoEfetivo}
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
