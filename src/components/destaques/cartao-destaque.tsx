"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarDots,
  Flag,
  HourglassMedium,
  ShareNetwork,
  Signature,
  Siren,
  UserCircle,
  type Icon,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type {
  DestaqueAcaoId,
  DestaqueCardItem,
  DestaqueIcone,
  DestaqueTom,
} from "@/lib/destaques";
import { cn } from "@/lib/utils";

const ICONES: Record<DestaqueIcone, Icon> = {
  signature: Signature,
  calendar: CalendarDots,
  share: ShareNetwork,
  hourglass: HourglassMedium,
  user: UserCircle,
};

const FILETE_CLS: Record<DestaqueTom, string | null> = {
  neutro: null,
  destaque: "bg-[var(--destaque)]",
  ok: "bg-[var(--ok)]",
  warn: "bg-[var(--warn)]",
  danger: "bg-[var(--danger)]",
  info: "bg-[var(--info)]",
};

const EYEBROW_TEXT_CLS: Record<DestaqueTom, string> = {
  neutro: "text-muted-foreground",
  destaque: "text-[var(--ok-text)]",
  ok: "text-[var(--ok-text)]",
  warn: "text-[var(--warn-text)]",
  danger: "text-[var(--danger-text)]",
  info: "text-[var(--info-text)]",
};

const MEDALHAO_CLS: Record<DestaqueTom, string> = {
  neutro: "bg-muted text-foreground",
  destaque: "bg-[var(--destaque-suave)] text-foreground",
  ok: "bg-[var(--ok-bg)] text-[var(--ok-text)]",
  warn: "bg-[var(--warn-bg)] text-[var(--warn-text)]",
  danger: "bg-[var(--danger-bg)] text-[var(--danger-text)]",
  info: "bg-[var(--info-bg)] text-[var(--info-text)]",
};

/** Cartão editorial padronizado dos destaques da home (T017/T018).
 *  Sub-modo `faixa` replica a pegada enxuta (~56px) do TermoBanner quando há
 *  apenas 1 item operacional leve; `carrossel` usa altura mínima fluida com
 *  items-stretch na linha para CLS = 0 sem cortar texto verticalmente. */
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
  const filete = FILETE_CLS[item.tom];
  const ehAviso =
    item.kind === "aviso_urgente" || item.kind === "aviso_importante";
  const IconeMidia = item.icone ? ICONES[item.icone] : null;
  const acaoId = item.acaoPrincipal?.acaoId;
  // Quando há handler e acaoId, vira botão de ação (ex.: abrir modal); sem
  // handler, cai no Link com href como fallback progressivo.
  const usarBotaoAcao = Boolean(acaoId && onAcaoCard);

  if (modo === "faixa") {
    const IconeFaixa =
      IconeMidia ??
      (item.kind === "aviso_urgente"
        ? Siren
        : item.kind === "aviso_importante"
          ? Flag
          : Signature);

    const tomFaixa =
      item.tom === "warn"
        ? "border border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]"
        : item.tom === "danger"
          ? "border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]"
          : item.tom === "info"
            ? "border border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info-text)]"
            : "bg-card text-foreground shadow-[var(--shadow-border)]";

    return (
      <article
        data-destaque-card={item.id}
        data-destaque-modo="faixa"
        className={cn(
          "group/card relative flex min-h-14 w-full items-center gap-3 overflow-hidden rounded-xl px-4 py-2.5 transition-[background-color,box-shadow] duration-150",
          tomFaixa
        )}
      >
        {item.acaoPrincipal &&
          (usarBotaoAcao && acaoId ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => onAcaoCard?.(acaoId, item)}
              aria-label={`${item.titulo}: ${item.acaoPrincipal.rotulo}`}
              className="absolute inset-0 z-10 h-full min-h-11 w-full cursor-pointer rounded-xl bg-transparent p-0 hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            />
          ) : (
            <Link
              href={item.acaoPrincipal.href}
              aria-label={`${item.titulo}: ${item.acaoPrincipal.rotulo}`}
              className="absolute inset-0 z-10 rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            />
          ))}
        <IconeFaixa
          size={16}
          weight="regular"
          aria-hidden
          className="shrink-0"
        />
        <div className="min-w-0 flex-1">
          <h3 className="inline text-sm font-semibold text-foreground">
            {item.titulo}
          </h3>
          {item.kind === "pendencia_cadastro" ? (
            <span className="mt-0.5 block text-xs text-muted-foreground sm:mt-0 sm:inline">
              <span aria-hidden className="hidden sm:inline">
                {" "}
                ·{" "}
              </span>
              {item.corpo}
            </span>
          ) : (
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {" "}
              · {item.corpo}
            </span>
          )}
        </div>
        {item.acaoPrincipal && (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-foreground sm:text-sm">
            {item.acaoPrincipal.rotulo}
            <ArrowRight
              size={14}
              aria-hidden
              className="transition-transform duration-150 group-hover/card:translate-x-0.5"
            />
          </span>
        )}
      </article>
    );
  }

  const superficieCard =
    item.kind === "aviso_urgente"
      ? "bg-card bg-[var(--danger)]/[0.04] dark:bg-[var(--danger)]/[0.08]"
      : item.kind === "aviso_importante"
        ? "bg-card bg-[var(--warn)]/[0.04] dark:bg-[var(--warn)]/[0.08]"
        : "bg-card";

  const acaoUnica = Boolean(item.acaoPrincipal) && !item.acaoSecundaria;

  return (
    <article
      data-destaque-card={item.id}
      data-destaque-modo={modo}
      data-destaque-ativo={ativo ? "true" : "false"}
      className={cn(
        "group/card relative flex h-full w-full overflow-hidden rounded-2xl shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-150",
        modo === "carrossel"
          ? "min-h-[172px] sm:min-h-[180px]"
          : "min-h-[156px] sm:min-h-[168px]",
        ativo && "hover:shadow-[var(--shadow-border-hover)]",
        superficieCard
      )}
    >
      {filete && (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-y-3 left-0 w-[3px] rounded-r-full",
            filete
          )}
        />
      )}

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

      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col p-3.5 sm:p-4",
          filete && "pl-4 sm:pl-5"
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-2">
          {ehAviso ? (
            <Badge
              variant="outline"
              className={cn(
                item.kind === "aviso_urgente"
                  ? "border-[var(--danger-border)] text-[var(--danger-text)]"
                  : "border-[var(--warn-border)] text-[var(--warn-text)]"
              )}
            >
              {item.kind === "aviso_urgente" ? (
                <Siren data-icon="inline-start" aria-hidden />
              ) : (
                <Flag data-icon="inline-start" aria-hidden />
              )}
              {item.eyebrow}
            </Badge>
          ) : (
            <p
              className={cn(
                "flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em]",
                EYEBROW_TEXT_CLS[item.tom]
              )}
            >
              {IconeMidia && (
                <IconeMidia
                  size={13}
                  weight="regular"
                  aria-hidden
                  className="shrink-0"
                />
              )}
              <span className="whitespace-nowrap">{item.eyebrow}</span>
            </p>
          )}

          {item.metaDireita && (
            <span className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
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

        <h3 className="mt-1.5 shrink-0 text-sm font-semibold leading-snug tracking-tight text-foreground sm:text-base">
          {item.titulo}
        </h3>

        <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {item.corpo}
        </p>

        {(item.acaoPrincipal || item.acaoSecundaria) && (
          <div className="mt-auto flex shrink-0 items-center gap-3 pt-2.5">
            {acaoUnica && item.acaoPrincipal ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground sm:text-sm">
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
                      className="relative z-10 min-h-11 border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/90 hover:text-secondary-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
                    >
                      {item.acaoPrincipal.rotulo}
                    </Button>
                  ) : (
                    <Link
                      href={item.acaoPrincipal.href}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "relative z-10 min-h-11 border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/90 hover:text-secondary-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
                      )}
                    >
                      {item.acaoPrincipal.rotulo}
                    </Link>
                  ))}
                {item.acaoSecundaria && (
                  <Link
                    href={item.acaoSecundaria.href}
                    className="relative z-10 inline-flex min-h-11 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
                  >
                    {item.acaoSecundaria.rotulo}
                  </Link>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {!ehAviso && IconeMidia && (
        <div
          aria-hidden
          className={cn(
            "mr-4 hidden size-10 shrink-0 place-items-center self-center rounded-full sm:grid",
            MEDALHAO_CLS[item.tom]
          )}
        >
          <IconeMidia size={20} weight="regular" />
        </div>
      )}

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
