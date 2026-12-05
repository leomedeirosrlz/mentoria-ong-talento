import { cn } from "@/lib/utils";
import { calcularFracao } from "./formatadores";

export type TomBarraCampanha = "lime" | "ok" | "destaque" | "neutro";

const PREENCHIMENTO_PRINCIPAL: Record<TomBarraCampanha, string> = {
  lime: "bg-[var(--brand-lime)]",
  ok: "bg-[var(--ok)]",
  destaque: "bg-[var(--destaque)]",
  neutro: "bg-muted-foreground/60",
};

const PREENCHIMENTO_PREVIA: Record<TomBarraCampanha, string> = {
  lime: "bg-[var(--brand-lime)]/40",
  ok: "bg-[var(--ok)]/35",
  destaque: "bg-[var(--destaque)]/45",
  neutro: "bg-muted-foreground/30",
};

/** Barra de progresso acessível animada exclusivamente via `scaleX` + `origin-left`
 *  (nunca `width`, respeitando spec 028 / conventions-ui.md). Suporta parcela
 *  consolidada + prévia "a consolidar" (FR-026). */
export function BarraProgressoCampanha({
  valor,
  maximo,
  valorConsolidado,
  tom = "lime",
  altura = "md",
  ariaLabel,
  className,
}: {
  valor: number;
  maximo: number;
  /** Quando informado e menor que `valor`, exibe o trecho acima como prévia translúcida. */
  valorConsolidado?: number;
  tom?: TomBarraCampanha;
  altura?: "sm" | "md";
  ariaLabel: string;
  className?: string;
}) {
  const totalLimitado = Math.max(0, Math.min(valor, maximo));
  const fracaoTotal = calcularFracao(totalLimitado, maximo);
  const temPrevia =
    valorConsolidado != null && valorConsolidado < totalLimitado;
  const fracaoConsolidada = temPrevia
    ? calcularFracao(valorConsolidado, maximo)
    : fracaoTotal;

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, maximo)}
      aria-valuenow={totalLimitado}
      className={cn(
        "relative w-full overflow-hidden rounded-full bg-muted",
        altura === "sm" ? "h-1.5" : "h-2.5",
        className
      )}
    >
      {temPrevia && (
        <span
          aria-hidden
          className={cn(
            "absolute inset-0 origin-left rounded-full transition-transform duration-300",
            PREENCHIMENTO_PREVIA[tom]
          )}
          style={{ transform: `scaleX(${fracaoTotal})` }}
        />
      )}
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 origin-left rounded-full transition-transform duration-300",
          PREENCHIMENTO_PRINCIPAL[tom]
        )}
        style={{ transform: `scaleX(${fracaoConsolidada})` }}
      />
    </div>
  );
}
