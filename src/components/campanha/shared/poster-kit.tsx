import type { ReactNode } from "react";
import {
  Coffee,
  Notebook,
  PenNib,
  CheckCircle,
} from "@phosphor-icons/react/dist/ssr";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ITENS_FISICOS_KIT, ROTULO_NIVEL_KIT } from "./formatadores";
import type { NivelKitCampanha } from "./tipos";

const SWATCH_ITEM: Record<
  string,
  { bg: string; acento: string; borda: string; labelCor: string }
> = {
  caderneta: {
    bg: "bg-[#dcc6a4] dark:bg-[#5c4c36]",
    acento: "bg-[var(--brand-lime)]",
    borda: "border-[#bfa57d] dark:border-[#786549]",
    labelCor: "Kraft natural",
  },
  canetas: {
    bg: "bg-[#cfb58e] dark:bg-[#50422f]",
    acento: "bg-[#558c36]",
    borda: "border-[#b2966e] dark:border-[#6e5c42]",
    labelCor: "Kraft e verde",
  },
  copo: {
    bg: "bg-[#ebe4d6] dark:bg-[#49453c]",
    acento: "bg-[#9c9586]",
    borda: "border-[#cfc6b4] dark:border-[#686256]",
    labelCor: "Bambu bege",
  },
};

function IconeItem({ id, size = 18 }: { id: string; size?: number }) {
  if (id === "caderneta") return <Notebook size={size} aria-hidden />;
  if (id === "canetas") return <PenNib size={size} aria-hidden />;
  return <Coffee size={size} aria-hidden />;
}

/** Pôster estático nativo (HTML/CSS) dos kits físicos da campanha — fallback
 *  de paridade informacional sem WebGL/GLB/vídeo. Aceita `visual3d` opcional
 *  para encaixe da frente 3D (T045) apenas nas rotas dedicadas. */
export function PosterKit({
  nivel,
  garantido = false,
  compacto = false,
  visual3d,
  rotuloExtra,
  className,
}: {
  nivel: Exclude<NivelKitCampanha, "nenhum">;
  garantido?: boolean;
  /** Versão reduzida para mini-prévia no card âncora (nunca carrega 3D). */
  compacto?: boolean;
  /** Slot opcional para viewer 3D isolado nas páginas dedicadas (/campanha). */
  visual3d?: ReactNode;
  rotuloExtra?: string | null;
  className?: string;
}) {
  const itens = ITENS_FISICOS_KIT[nivel];

  if (compacto) {
    return (
      <div
        aria-label={`${ROTULO_NIVEL_KIT[nivel]}: ${itens.map((i) => i.nome).join(", ")}`}
        className={cn(
          "flex shrink-0 items-center gap-1.5 rounded-xl border border-border/70 bg-[#f6f1e7] p-2 dark:bg-[#232019]",
          className
        )}
      >
        {itens.map((item) => {
          const swatch = SWATCH_ITEM[item.id] ?? SWATCH_ITEM.caderneta;
          return (
            <span
              key={item.id}
              title={item.nome}
              className={cn(
                "relative grid size-9 place-items-center rounded-lg border text-[#2b2d28] dark:text-[#f2efe8]",
                swatch.bg,
                swatch.borda
              )}
            >
              <IconeItem id={item.id} size={16} />
              <span
                aria-hidden
                className={cn(
                  "absolute bottom-1 right-1 size-1.5 rounded-full",
                  swatch.acento
                )}
              />
            </span>
          );
        })}
      </div>
    );
  }

  return (
    <figure
      className={cn(
        "@container overflow-hidden rounded-2xl bg-[#f5efe4] p-4 shadow-[var(--shadow-border)] dark:bg-[#211e18] sm:p-5",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold tracking-tight text-foreground">
            {ROTULO_NIVEL_KIT[nivel]}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {itens.length} {itens.length === 1 ? "item" : "itens"}
          </span>
        </div>
        {garantido ? (
          <Badge
            variant="outline"
            className="gap-1 border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
          >
            <CheckCircle size={12} weight="fill" aria-hidden />
            Garantido
          </Badge>
        ) : rotuloExtra ? (
          <Badge variant="outline" className="text-muted-foreground">
            {rotuloExtra}
          </Badge>
        ) : null}
      </div>

      {visual3d ? (
        <div className="mt-3 overflow-hidden rounded-xl border border-border/60 bg-card">
          {visual3d}
        </div>
      ) : (
        <div
          className={cn(
            "mt-3 grid gap-2.5",
            itens.length === 3 ? "grid-cols-1 @xl:grid-cols-3" : "grid-cols-1 @sm:grid-cols-2"
          )}
        >
          {itens.map((item) => {
            const swatch = SWATCH_ITEM[item.id] ?? SWATCH_ITEM.caderneta;
            return (
              <div
                key={item.id}
                className={cn(
                  "flex flex-col justify-between gap-4 rounded-xl border p-3.5 text-[#23211c] dark:text-[#f3efe6]",
                  swatch.bg,
                  swatch.borda
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-8 place-items-center rounded-lg bg-white/55 text-[#23211c] dark:bg-black/25 dark:text-[#f3efe6]">
                    <IconeItem id={item.id} size={18} />
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-medium opacity-85">
                    <span
                      aria-hidden
                      className={cn("size-2 rounded-full", swatch.acento)}
                    />
                    {swatch.labelCor}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-semibold leading-snug">{item.nome}</p>
                  <p className="mt-0.5 text-xs leading-snug opacity-80">
                    {item.material}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <figcaption className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Composição ilustrativa de materiais e cores da edição. A visualização interativa em 3D entra de forma opcional quando habilitada.
      </figcaption>
    </figure>
  );
}
