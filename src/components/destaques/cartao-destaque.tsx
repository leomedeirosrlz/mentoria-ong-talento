"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Flag, Siren } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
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

function ChipContextoBanner({ item }: { item: DestaqueCardItem }) {
  if (item.kind === "aviso_urgente") {
    return (
      <Badge className="border-transparent bg-[var(--danger)] text-[var(--status-foreground)]">
        <Siren data-icon="inline-start" aria-hidden />
        {item.eyebrow}
      </Badge>
    );
  }
  if (item.kind === "aviso_importante") {
    return (
      <Badge className="border-transparent bg-[var(--warn)] text-[var(--status-foreground)]">
        <Flag data-icon="inline-start" aria-hidden />
        {item.eyebrow}
      </Badge>
    );
  }
  return (
    <span className="inline-flex h-5 w-fit max-w-full shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-2.5 text-[11px] font-medium text-white backdrop-blur-sm">
      <span
        aria-hidden
        className={cn("size-1.5 shrink-0 rounded-full", classeDotChip(item))}
      />
      <span className="truncate">{item.eyebrow}</span>
    </span>
  );
}

/** Cartão editorial full-bleed dos destaques da home (T017/T018 + Redesign 031/035).
 *  Sub-modo `faixa` mantém altura compacta (76–84px) com imagem + scrim horizontal
 *  para 1 único item operacional; `carrossel` e `cheio` usam scrim direcional com
 *  contraste WCAG > 9:1 no texto branco e CTA pílula branca de alto contraste. */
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

  if (modo === "faixa") {
    const acaoUnicaFaixa =
      Boolean(item.acaoPrincipal) && !item.acaoSecundaria;

    return (
      <article
        data-destaque-card={item.id}
        data-destaque-modo="faixa"
        className="group/card relative flex min-h-[76px] w-full items-center gap-3 overflow-hidden rounded-2xl bg-[#282925] px-4 py-2.5 text-white shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-150 sm:min-h-[84px]"
      >
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0",
            FALLBACK_RADIAL_CLS[item.kind]
          )}
        />
        {mostrarImagem && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imagemSrc}
              alt=""
              aria-hidden
              onError={() => setImagemErroSrc(imagemSrc)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[70%_25%] transition-transform duration-300 sm:object-[75%_center] [@media(hover:hover)]:group-hover/card:scale-[1.02]"
            />
          </>
        )}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(96deg,hsl(75_8%_10%/0.94)_0%,hsl(75_8%_10%/0.84)_58%,hsl(75_8%_10%/0.36)_100%)]"
        />

        {acaoUnicaFaixa &&
          item.acaoPrincipal &&
          (usarBotaoAcao && acaoId ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => onAcaoCard?.(acaoId, item)}
              aria-label={`${item.titulo}: ${item.acaoPrincipal.rotulo}`}
              className="absolute inset-0 z-10 h-full min-h-11 w-full cursor-pointer rounded-2xl bg-transparent p-0 hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            />
          ) : (
            <Link
              href={item.acaoPrincipal.href}
              aria-label={`${item.titulo}: ${item.acaoPrincipal.rotulo}`}
              className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            />
          ))}

        <div className="relative min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {item.kind === "aviso_urgente" ||
            item.kind === "aviso_importante" ? (
              <ChipContextoBanner item={item} />
            ) : (
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  classeDotChip(item)
                )}
              />
            )}
            <h3 className="truncate text-sm font-semibold leading-tight text-white">
              {item.titulo}
            </h3>
          </div>
          <p
            data-destaque-corpo=""
            className="mt-0.5 line-clamp-2 text-xs leading-snug text-white/85"
          >
            {item.corpo}
          </p>
        </div>

        {(item.acaoPrincipal || item.acaoSecundaria) && (
          <div className="relative flex shrink-0 items-center gap-2">
            {acaoUnicaFaixa && item.acaoPrincipal ? (
              <span className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-[#323232] shadow-xs transition-colors group-hover/card:bg-white/90">
                {item.acaoPrincipal.rotulo}
                <ArrowRight
                  size={13}
                  aria-hidden
                  className="transition-transform duration-150 group-hover/card:translate-x-0.5"
                />
              </span>
            ) : (
              <>
                {item.acaoPrincipal &&
                  (usarBotaoAcao && acaoId ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onAcaoCard?.(acaoId, item)}
                      className="relative z-10 min-h-11 rounded-full border-transparent bg-white px-3.5 text-xs font-semibold text-[#323232] hover:bg-white/90 hover:text-[#323232] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
                    >
                      {item.acaoPrincipal.rotulo}
                      <ArrowRight size={13} aria-hidden />
                    </Button>
                  ) : (
                    <Link
                      href={item.acaoPrincipal.href}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "relative z-10 min-h-11 rounded-full border-transparent bg-white px-3.5 text-xs font-semibold text-[#323232] hover:bg-white/90 hover:text-[#323232] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
                      )}
                    >
                      {item.acaoPrincipal.rotulo}
                      <ArrowRight size={13} aria-hidden />
                    </Link>
                  ))}
                {item.acaoSecundaria && (
                  <Link
                    href={item.acaoSecundaria.href}
                    className="relative z-10 inline-flex min-h-11 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-white/85 underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
                  >
                    {item.acaoSecundaria.rotulo}
                  </Link>
                )}
              </>
            )}
          </div>
        )}
      </article>
    );
  }

  const acaoUnica = Boolean(item.acaoPrincipal) && !item.acaoSecundaria;

  return (
    <article
      data-destaque-card={item.id}
      data-destaque-modo={modo}
      data-destaque-ativo={ativo ? "true" : "false"}
      className={cn(
        "group/card relative flex h-full w-full overflow-hidden rounded-2xl bg-[#282925] text-white shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-150",
        modo === "carrossel"
          ? "min-h-[172px] sm:min-h-[180px]"
          : "min-h-[156px] sm:min-h-[168px]",
        ativo && "hover:shadow-[var(--shadow-border-hover)]"
      )}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0",
          FALLBACK_RADIAL_CLS[item.kind]
        )}
      />
      {mostrarImagem && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imagemSrc}
            alt=""
            aria-hidden
            onError={() => setImagemErroSrc(imagemSrc)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[70%_25%] transition-transform duration-300 sm:object-[75%_center] [@media(hover:hover)]:group-hover/card:scale-[1.02]"
          />
        </>
      )}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(12deg,hsl(75_8%_10%/0.94)_0%,hsl(75_8%_10%/0.82)_58%,hsl(75_8%_10%/0.34)_100%)] sm:bg-[linear-gradient(96deg,hsl(75_8%_10%/0.92)_0%,hsl(75_8%_10%/0.80)_48%,hsl(75_8%_10%/0.24)_100%)]"
      />

      {acaoUnica &&
        item.acaoPrincipal &&
        (usarBotaoAcao && acaoId ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => onAcaoCard?.(acaoId, item)}
            aria-label={`${item.titulo}: ${item.acaoPrincipal.rotulo}`}
            className="absolute inset-0 z-10 h-full min-h-11 w-full cursor-pointer rounded-2xl bg-transparent p-0 hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          />
        ) : (
          <Link
            href={item.acaoPrincipal.href}
            aria-label={`${item.titulo}: ${item.acaoPrincipal.rotulo}`}
            className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          />
        ))}

      <div className="relative flex min-w-0 flex-1 flex-col p-4 sm:max-w-[66%] sm:p-5">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <ChipContextoBanner item={item} />

          {item.metaDireita && (
            <span className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-white/80 sm:text-[11px]">
              {item.metaDireitaCurta ? (
                <>
                  <span className="sm:hidden">{item.metaDireitaCurta}</span>
                  <span className="hidden sm:inline">{item.metaDireita}</span>
                </>
              ) : (
                item.metaDireita
              )}
            </span>
          )}
        </div>

        <h3 className="mt-2 shrink-0 text-base font-semibold leading-snug tracking-tight text-white sm:text-lg">
          {item.titulo}
        </h3>

        <p
          data-destaque-corpo=""
          className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/85 sm:text-sm"
        >
          {item.corpo}
        </p>

        {(item.acaoPrincipal || item.acaoSecundaria) && (
          <div className="mt-auto flex shrink-0 flex-wrap items-center gap-3 pt-3">
            {acaoUnica && item.acaoPrincipal ? (
              <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-[#323232] shadow-xs transition-colors group-hover/card:bg-white/90 sm:min-h-8">
                {item.acaoPrincipal.rotulo}
                <ArrowRight
                  size={14}
                  aria-hidden
                  className="transition-transform duration-150 group-hover/card:translate-x-0.5"
                />
              </span>
            ) : (
              <>
                {item.acaoPrincipal &&
                  (usarBotaoAcao && acaoId ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onAcaoCard?.(acaoId, item)}
                      className="relative z-10 min-h-11 rounded-full border-transparent bg-white px-3.5 text-xs font-semibold text-[#323232] hover:bg-white/90 hover:text-[#323232] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
                    >
                      {item.acaoPrincipal.rotulo}
                      <ArrowRight size={14} aria-hidden />
                    </Button>
                  ) : (
                    <Link
                      href={item.acaoPrincipal.href}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "relative z-10 min-h-11 rounded-full border-transparent bg-white px-3.5 text-xs font-semibold text-[#323232] hover:bg-white/90 hover:text-[#323232] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
                      )}
                    >
                      {item.acaoPrincipal.rotulo}
                      <ArrowRight size={14} aria-hidden />
                    </Link>
                  ))}
                {item.acaoSecundaria && (
                  <Link
                    href={item.acaoSecundaria.href}
                    className="relative z-10 inline-flex min-h-11 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-white/85 underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
                  >
                    {item.acaoSecundaria.rotulo}
                  </Link>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {modo === "carrossel" && !ativo && onFocarCard && (
        <Button
          type="button"
          variant="ghost"
          onClick={onFocarCard}
          aria-label={`Ver destaque: ${item.titulo}`}
          className="absolute inset-0 z-20 h-full w-full rounded-2xl bg-transparent p-0 hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        />
      )}
    </article>
  );
}
