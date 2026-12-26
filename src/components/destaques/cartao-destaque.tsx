"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import { Button, buttonVariants } from "@/components/ui/button";
import type {
  DestaqueAcaoId,
  DestaqueCardItem,
  DestaqueCardTipo,
} from "@/lib/destaques";
import { cn } from "@/lib/utils";

const BANNERS_IMAGEM: Record<DestaqueCardTipo, string> = {
  pendencia_cadastro: "/banners/banner-cadastro.webp",
  termo: "/banners/banner-documentos.webp",
  documentos: "/banners/banner-documentos.webp",
  disponibilidade: "/banners/banner-agenda.webp",
  aviso_importante: "/banners/banner-aviso-importante.webp",
  aviso_urgente: "/banners/banner-aviso-urgente.webp",
};

const FALLBACK_RADIAL_CLS: Record<DestaqueCardTipo, string> = {
  pendencia_cadastro:
    "bg-[radial-gradient(circle_at_85%_40%,hsl(78_54%_52%/0.18),transparent_62%)]",
  termo:
    "bg-[radial-gradient(circle_at_85%_40%,hsl(48_100%_60%/0.16),transparent_62%)]",
  documentos:
    "bg-[radial-gradient(circle_at_85%_40%,hsl(195_65%_62%/0.16),transparent_62%)]",
  disponibilidade:
    "bg-[radial-gradient(circle_at_85%_40%,hsl(78_54%_52%/0.18),transparent_62%)]",
  aviso_importante:
    "bg-[radial-gradient(circle_at_85%_40%,hsl(28_90%_44%/0.2),transparent_62%)]",
  aviso_urgente:
    "bg-[radial-gradient(circle_at_85%_40%,hsl(0_78%_48%/0.22),transparent_62%)]",
};

function classeDotChip(item: DestaqueCardItem): string {
  if (item.tom === "info") return "bg-[hsl(195_65%_62%)]";
  if (item.kind === "termo" || item.kind === "disponibilidade") {
    return "bg-[var(--destaque)]";
  }
  if (item.kind === "documentos") {
    return item.tom === "neutro" ? "bg-white/70" : "bg-[var(--destaque)]";
  }
  if (item.tom === "warn") return "bg-[var(--brand-lime)]";
  if (item.tom === "ok") return "bg-[var(--ok)]";
  return "bg-white/70";
}

function ContextoBannerAcessivel({ item }: { item: DestaqueCardItem }) {
  return <span className="sr-only">{`${item.eyebrow}: `}</span>;
}

const PILULA = "bg-[#f6f6e8] text-xs font-semibold text-[#1e2923] sm:text-sm";

/** Destaque baixo da home: uma linha de título e a ação. O texto do aviso
 *  abre no toque; aqui ele segue só para o leitor de tela. */
export function CartaoDestaque({
  item,
  modo,
  ativo,
  onFocarCard,
  onAcaoCard,
}: {
  item: DestaqueCardItem;
  modo: "faixa" | "cheio" | "carrossel";
  ativo: boolean;
  onFocarCard?: () => void;
  onAcaoCard?: (acaoId: DestaqueAcaoId, item: DestaqueCardItem) => void;
}) {
  const imagemSrc = BANNERS_IMAGEM[item.kind];
  const [imagemErroSrc, setImagemErroSrc] = useState<string | null>(null);
  const mostrarImagem = imagemErroSrc !== imagemSrc;
  const acaoId = item.acaoPrincipal?.acaoId;
  // Quando há handler e acaoId, vira botão de ação (ex.: abrir modal); sem
  // handler, cai no Link com href como fallback progressivo.
  const usarBotaoAcao = Boolean(acaoId && onAcaoCard);
  const acaoUnica = Boolean(item.acaoPrincipal) && !item.acaoSecundaria;
  const meta = item.metaDireitaCurta ?? item.metaDireita;

  return (
    <article
      data-destaque-card={item.id}
      data-destaque-modo={modo}
      data-destaque-ativo={modo === "faixa" ? undefined : ativo ? "true" : "false"}
      className={cn(
        "squircle group/card relative flex h-full min-h-24 w-full flex-col justify-center gap-1.5 overflow-hidden rounded-[var(--radius-banner)] bg-[#161a18] px-4 py-2.5 text-white shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-150 sm:min-h-[120px] sm:gap-3 sm:px-6",
        ativo && "hover:shadow-[var(--shadow-border-hover)]"
      )}
    >
      <div aria-hidden className={cn("pointer-events-none absolute inset-0", FALLBACK_RADIAL_CLS[item.kind])} />
      {mostrarImagem && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imagemSrc}
          alt=""
          aria-hidden
          onError={() => setImagemErroSrc(imagemSrc)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[70%_25%] sm:object-[75%_center]"
        />
      )}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(96deg,hsl(75_8%_10%/0.94)_0%,hsl(75_8%_10%/0.86)_60%,hsl(75_8%_10%/0.42)_100%)]"
      />

      {acaoUnica &&
        item.acaoPrincipal &&
        (usarBotaoAcao && acaoId ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => onAcaoCard?.(acaoId, item)}
            aria-label={`${item.titulo}: ${item.acaoPrincipal.rotulo}`}
            className="absolute inset-0 z-10 h-full min-h-11 w-full cursor-pointer rounded-[var(--radius-banner)] md:h-full bg-transparent p-0 hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          />
        ) : (
          <Link
            href={item.acaoPrincipal.href}
            aria-label={`${item.titulo}: ${item.acaoPrincipal.rotulo}`}
            className="absolute inset-0 z-10 rounded-[var(--radius-banner)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          />
        ))}

      <h3 className="relative flex min-w-0 items-center gap-2 text-sm leading-tight font-semibold text-white sm:text-lg">
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", classeDotChip(item))} />
        <span className="line-clamp-2 sm:line-clamp-1">
          <ContextoBannerAcessivel item={item} />
          {item.titulo}
        </span>
      </h3>
      <p data-destaque-corpo="" className="sr-only">
        {item.corpo}
      </p>

      <div className="relative flex min-w-0 items-center gap-3">
        {item.acaoPrincipal &&
          (acaoUnica ? (
            <span className={cn("inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-4 transition-colors duration-150 group-hover/card:bg-white sm:min-h-10", PILULA)}>
              {item.acaoPrincipal.rotulo}
              <ArrowUpRight size={15} weight="bold" aria-hidden />
            </span>
          ) : usarBotaoAcao && acaoId ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onAcaoCard?.(acaoId, item)}
              className={cn("relative z-10 min-h-11 rounded-full border-transparent px-4 hover:bg-white hover:text-[#1e2923] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f5d95a]", PILULA)}
            >
              {item.acaoPrincipal.rotulo}
              <ArrowUpRight size={15} weight="bold" aria-hidden />
            </Button>
          ) : (
            <Link
              href={item.acaoPrincipal.href}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "relative z-10 min-h-11 rounded-full border-transparent px-4 hover:bg-white hover:text-[#1e2923] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f5d95a]",
                PILULA
              )}
            >
              {item.acaoPrincipal.rotulo}
              <ArrowUpRight size={15} weight="bold" aria-hidden />
            </Link>
          ))}
        {item.acaoSecundaria && (
          <Link
            href={item.acaoSecundaria.href}
            className="relative z-10 inline-flex min-h-11 items-center rounded-md px-1.5 text-xs text-white/85 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            {item.acaoSecundaria.rotulo}
          </Link>
        )}
        <span aria-hidden className="ml-auto min-w-0 truncate text-xs text-white/80">
          {item.eyebrow}
          {meta && <span className="max-sm:hidden"> · {meta}</span>}
        </span>
      </div>

      {modo === "carrossel" && !ativo && onFocarCard && (
        <Button
          type="button"
          variant="ghost"
          onClick={onFocarCard}
          aria-label={`Ver destaque: ${item.titulo}`}
          className="absolute inset-0 z-20 h-full w-full rounded-[var(--radius-banner)] md:h-full bg-transparent p-0 hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        />
      )}
    </article>
  );
}
