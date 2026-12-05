import {
  CheckCircle,
  Clock,
  Info,
  LockSimple,
} from "@phosphor-icons/react/dist/ssr";
import { cn } from "@/lib/utils";
import { calcularFracao } from "./formatadores";

export type EstadoMarcoCampanha =
  | "bloqueado"
  | "ativo"
  | "confirmando"
  | "desbloqueado";

export type MarcoCampanhaItem = {
  id: string;
  titulo: string;
  subtitulo: string;
  imagemSrc: string;
  imagemAlt: string;
  estado: EstadoMarcoCampanha;
  rotuloEstado: string;
  progresso?: {
    atual: number;
    total: number;
  } | null;
  tomConfirmacao?: "info" | "warn";
};

export type TomTrilhaMarcos = "lime" | "destaque";
export type TomConectorTrilha = "padrao" | "ok" | "info" | "warn" | "neutro";

const COR_FILL_CONECTOR: Record<
  Exclude<TomConectorTrilha, "padrao">,
  string
> = {
  ok: "bg-[var(--ok)]",
  info: "bg-[var(--info)]",
  warn: "bg-[var(--warn)]",
  neutro: "bg-muted-foreground/40",
};

function SeloCantoMarco({ marco }: { marco: MarcoCampanhaItem }) {
  if (marco.estado === "desbloqueado") {
    return (
      <span
        aria-hidden
        className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-card/95 text-[var(--ok)] shadow-xs"
      >
        <CheckCircle size={16} weight="fill" />
      </span>
    );
  }

  if (marco.estado === "confirmando") {
    const warn = marco.tomConfirmacao === "warn";
    return (
      <span
        aria-hidden
        className={cn(
          "absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full shadow-xs",
          warn
            ? "bg-[var(--warn-bg)] text-[var(--warn-text)]"
            : "bg-[var(--info-bg)] text-[var(--info-text)]"
        )}
      >
        {warn ? <Info size={14} weight="bold" /> : <Clock size={14} weight="bold" />}
      </span>
    );
  }

  if (marco.estado === "bloqueado") {
    return (
      <span
        aria-hidden
        className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-background/85 text-muted-foreground shadow-xs"
      >
        <LockSimple size={13} weight="bold" />
      </span>
    );
  }

  return null;
}

function IndicadorProgressoMarco({
  progresso,
  tom,
}: {
  progresso: NonNullable<MarcoCampanhaItem["progresso"]>;
  tom: TomTrilhaMarcos;
}) {
  const corAtiva =
    tom === "destaque" ? "bg-[var(--destaque)]" : "bg-[var(--brand-lime)]";

  if (progresso.total > 0 && progresso.total <= 5) {
    const atual = Math.max(0, Math.min(progresso.atual, progresso.total));
    return (
      <div
        aria-hidden
        className="mt-1 flex max-w-[107px] items-center gap-1 sm:max-w-[120px]"
      >
        {Array.from({ length: progresso.total }, (_, idx) => (
          <span
            key={idx}
            className={cn(
              "h-1 flex-1 rounded-full",
              idx < atual ? corAtiva : "bg-border"
            )}
          />
        ))}
      </div>
    );
  }

  const fracao = calcularFracao(progresso.atual, progresso.total);
  return (
    <div
      aria-hidden
      className="relative mt-1 h-1 max-w-[107px] overflow-hidden rounded-full bg-muted sm:max-w-[120px]"
    >
      <span
        className={cn(
          "absolute inset-0 origin-left rounded-full transition-transform duration-300",
          corAtiva
        )}
        style={{ transform: `scaleX(${fracao})` }}
      />
    </div>
  );
}

function corTextoStatus(marco: MarcoCampanhaItem): string {
  if (marco.estado === "desbloqueado") return "font-medium text-[var(--ok-text)]";
  if (marco.estado === "confirmando") {
    return marco.tomConfirmacao === "warn"
      ? "font-medium text-[var(--warn-text)]"
      : "font-medium text-[var(--info-text)]";
  }
  if (marco.estado === "ativo") return "font-medium text-foreground";
  return "text-muted-foreground";
}

export function TrilhaMarcosCampanha({
  marcos,
  tom = "lime",
  conectorFracao = 0,
  conectorTom = "padrao",
  className,
}: {
  marcos: readonly [MarcoCampanhaItem, MarcoCampanhaItem];
  tom?: TomTrilhaMarcos;
  conectorFracao?: number;
  conectorTom?: TomConectorTrilha;
  className?: string;
}) {
  const fracao = Math.max(0, Math.min(1, conectorFracao));
  const corConector =
    conectorTom === "padrao"
      ? tom === "destaque"
        ? "bg-[var(--destaque)]"
        : "bg-[var(--brand-lime)]"
      : COR_FILL_CONECTOR[conectorTom];

  return (
    <div
      data-trilha-marcos={tom}
      className={cn("grid grid-cols-2 gap-3 sm:gap-4", className)}
    >
      {marcos.map((marco, idx) => {
        const bloqueado = marco.estado === "bloqueado";
        return (
          <div
            key={marco.id}
            data-marco-id={marco.id}
            data-marco-estado={marco.estado}
            className="flex min-w-0 flex-col gap-1.5"
          >
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="relative aspect-[4/3] h-20 max-h-20 shrink-0 overflow-hidden rounded-xl bg-muted/40 sm:h-[88px] sm:max-h-24">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={marco.imagemSrc}
                  alt={marco.imagemAlt}
                  width={400}
                  height={300}
                  className={cn(
                    "h-full w-full object-cover transition-opacity duration-200",
                    bloqueado && "opacity-55 grayscale-[35%]"
                  )}
                />
                <SeloCantoMarco marco={marco} />
              </div>

              {idx === 0 && (
                <div
                  aria-hidden
                  className="relative h-0.5 flex-1 overflow-hidden rounded-full bg-border"
                >
                  <span
                    className={cn(
                      "absolute inset-0 origin-left rounded-full transition-transform duration-300",
                      corConector
                    )}
                    style={{ transform: `scaleX(${fracao})` }}
                  />
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold leading-tight text-foreground sm:text-sm">
                {marco.titulo}
              </p>
              <p className="text-xs leading-tight text-muted-foreground sm:text-[11px]">
                {marco.subtitulo}
              </p>
              {marco.estado === "ativo" && marco.progresso && (
                <IndicadorProgressoMarco progresso={marco.progresso} tom={tom} />
              )}
              <p className={cn("text-xs leading-tight", corTextoStatus(marco))}>
                {marco.rotuloEstado}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
