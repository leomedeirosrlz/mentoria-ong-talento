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

function corAnelSelecao(tom: TomTrilhaMarcos): string {
  return tom === "destaque"
    ? "ring-2 ring-[var(--destaque)]"
    : "ring-2 ring-[var(--brand-lime)]";
}

function corCardSelecionado(tom: TomTrilhaMarcos): string {
  return tom === "destaque"
    ? "border-[var(--destaque)] bg-[var(--destaque)]/[0.06]"
    : "border-primary bg-primary/[0.06]";
}

export function TrilhaMarcosCampanha({
  marcos,
  tom = "lime",
  conectorFracao = 0,
  conectorTom = "padrao",
  selecionadoId,
  onSelecionar,
  className,
}: {
  marcos: readonly [MarcoCampanhaItem, MarcoCampanhaItem];
  tom?: TomTrilhaMarcos;
  conectorFracao?: number;
  conectorTom?: TomConectorTrilha;
  /** Marco destacado na vitrine 3D da página da campanha. */
  selecionadoId?: string;
  /** Quando presente, cada marco vira o seletor do kit exibido abaixo. */
  onSelecionar?: (marcoId: string) => void;
  className?: string;
}) {
  const fracao = Math.max(0, Math.min(1, conectorFracao));
  const corConector =
    conectorTom === "padrao"
      ? tom === "destaque"
        ? "bg-[var(--destaque)]"
        : "bg-[var(--brand-lime)]"
      : COR_FILL_CONECTOR[conectorTom];
  const interativo = typeof onSelecionar === "function";

  const renderMarco = (marco: MarcoCampanhaItem) => {
    const bloqueado = marco.estado === "bloqueado";
    const selecionado = interativo && marco.id === selecionadoId;
    const conteudo = (
      <>
        <div
          className={cn(
            "relative aspect-[4/3] h-20 max-h-20 max-w-full shrink-0 self-start overflow-hidden rounded-xl bg-muted/40 sm:h-[88px] sm:max-h-24",
            selecionado && corAnelSelecao(tom)
          )}
        >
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
          <p className={cn("break-words text-xs leading-tight", corTextoStatus(marco))}>
            {marco.rotuloEstado}
          </p>
        </div>
      </>
    );

    if (interativo) {
      return (
        // eslint-disable-next-line realiza/no-restricted-syntax -- card-tile simétrico com imagem: evita md:h-8 e whitespace-nowrap do Button
        <button
          key={marco.id}
          type="button"
          data-marco-id={marco.id}
          data-marco-estado={marco.estado}
          aria-pressed={selecionado}
          onClick={() => onSelecionar(marco.id)}
          className={cn(
            "flex h-full w-full min-w-0 cursor-pointer flex-col items-stretch justify-start gap-2 rounded-xl border p-2 text-left transition-[border-color,background-color] duration-150 ease-snappy outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-3",
            selecionado
              ? corCardSelecionado(tom)
              : "border-border/70 bg-card hover:border-foreground/25 hover:bg-muted/30"
          )}
        >
          {conteudo}
        </button>
      );
    }

    return (
      <div
        key={marco.id}
        data-marco-id={marco.id}
        data-marco-estado={marco.estado}
        className="flex min-w-0 flex-col gap-1.5"
      >
        {conteudo}
      </div>
    );
  };

  return (
    <div
      data-trilha-marcos={tom}
      role={interativo ? "group" : undefined}
      aria-label={interativo ? "Escolher kit para visualizar" : undefined}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_16px_minmax(0,1fr)] items-stretch gap-1.5 sm:grid-cols-[minmax(0,1fr)_48px_minmax(0,1fr)] sm:gap-3",
        className
      )}
    >
      {renderMarco(marcos[0])}

      <div
        aria-hidden
        data-trilha-conector=""
        className={cn(
          "relative h-0.5 w-full self-start overflow-hidden rounded-full bg-border",
          interativo ? "mt-12 sm:mt-14" : "mt-10 sm:mt-11"
        )}
      >
        <span
          className={cn(
            "absolute inset-0 origin-left rounded-full transition-transform duration-150 ease-snappy",
            corConector
          )}
          style={{ transform: `scaleX(${fracao})` }}
        />
      </div>

      {renderMarco(marcos[1])}
    </div>
  );
}

/** Variante compacta da trilha para o card de home: thumbs com selo, conector
 *  de progresso e uma linha "título · estado" por marco. Não é interativa —
 *  o card inteiro já é o link para a página da campanha. */
export function TrilhaMarcosMiniCampanha({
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
            className="flex min-w-0 flex-col gap-1"
          >
            <div className="flex items-center gap-2">
              <div className="relative aspect-[4/3] h-12 max-h-12 shrink-0 overflow-hidden rounded-lg bg-white/10 sm:h-14 sm:max-h-14">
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
                  className="relative h-0.5 flex-1 overflow-hidden rounded-full bg-white/20"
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
              <p className="text-xs font-semibold leading-tight text-white">
                {marco.titulo}
              </p>
              <p
                className={cn(
                  "text-[11px] leading-tight",
                  marco.estado === "desbloqueado"
                    ? "font-medium text-[#c8e878]"
                    : bloqueado
                      ? "text-white/70"
                      : "font-medium text-white/85"
                )}
              >
                {marco.rotuloEstado}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
