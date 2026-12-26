"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { Dialog as Base } from "@base-ui/react/dialog";
import { ConquistaEmblema } from "@/components/conquista-emblema";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { RaridadeConquista } from "@/lib/conquistas";
import { cn } from "@/lib/utils";
import type { FestaNova } from "./novas";
import { soltarPapel } from "./papel-picado";

// O momento do desbloqueio, em tela cheia: a peça chega apagada, treme,
// acende num estouro e só então vêm o nome, o que foi feito, a barra e o
// botão. Só transform e opacity (o ritmo vive no bloco "conquistas" do
// globals.css).

const LizaBlob = dynamic(
  () => import("@/components/liza/liza-blob").then((m) => m.LizaBlob),
  { ssr: false }
);

/** 0 chega · 1 treme · 2 acende · 3 nome · 4 frase · 5 barra · 6 botões */
const FIM = 6;
const ROTEIRO: Record<RaridadeConquista, number[]> = {
  inicial: [180, 500, 700, 850, 1000, 1200],
  constancia: [220, 650, 880, 1060, 1240, 1480],
  marco_grande: [260, 820, 1080, 1290, 1500, 1780],
  lendaria: [300, 1000, 1280, 1500, 1730, 2050],
};
const VIBRA: Record<RaridadeConquista, number[]> = {
  inicial: [25],
  constancia: [35],
  marco_grande: [30, 60, 45],
  lendaria: [35, 60, 35, 60, 80],
};

const semMovimento = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Raios em cor chapada (sem degradê): 12 fatias de um disco. */
const RAIOS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6;
  const b = a + Math.PI / 13;
  const p = (t: number) =>
    `${(100 + 100 * Math.cos(t)).toFixed(2)} ${(100 + 100 * Math.sin(t)).toFixed(2)}`;
  return `M100 100L${p(a)}L${p(b)}Z`;
}).join("");

function Raios({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden className={cn("absolute", className)}>
      <path d={RAIOS} fill="#FFD531" />
    </svg>
  );
}

function Cena({
  festa,
  restantes,
  aoContinuar,
  aoVerOutras,
  aoMostrar,
  botao,
  focar,
}: {
  botao: RefObject<HTMLButtonElement | null>;
  /** só nas seguintes da fila: a primeira recebe o foco da própria janela,
   *  que assim sabe para onde devolver ao fechar */
  focar: boolean;
  festa: FestaNova;
  restantes: number;
  aoContinuar: () => void;
  aoVerOutras: () => void;
  aoMostrar?: (festa: FestaNova) => Promise<boolean>;
}) {
  const [parado] = useState(semMovimento);
  const [fase, setFase] = useState(parado ? FIM : 0);
  const [mostra, setMostra] = useState<"nao" | "indo" | "feito">("nao");
  const canvas = useRef<HTMLCanvasElement>(null);
  const palco = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const { forca, barra } = festa;
  const aceso = fase >= 2;
  const grande = forca === "marco_grande" || forca === "lendaria";

  // a Liza baixa antes do estouro, não no meio dele
  useEffect(() => {
    if (grande) void import("@/components/liza/liza-blob");
  }, [grande]);

  useEffect(() => {
    if (focar) botao.current?.focus({ preventScroll: true });
    if (parado) return;
    const t = ROTEIRO[forca].map((ms, i) =>
      window.setTimeout(() => setFase(i + 1), ms)
    );
    timers.current = t;
    return () => t.forEach(clearTimeout);
  }, [botao, focar, forca, parado]);

  useEffect(() => {
    if (!aceso || parado || !canvas.current || !palco.current) return;
    // sem toque anterior o navegador recusa e reclama no console
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(VIBRA[forca]);
    const c = canvas.current.getBoundingClientRect();
    const p = palco.current.getBoundingClientRect();
    return soltarPapel(canvas.current, forca, {
      x: p.left + p.width / 2 - c.left,
      y: p.top + p.height / 2 - c.top,
    });
  }, [aceso, forca, parado]);

  const pular = useCallback(() => {
    timers.current.forEach(clearTimeout);
    setFase(FIM);
  }, []);

  const entra = (desde: number) => cn("cq-entra", fase >= desde && "cq-veio");
  const pct = (v: number) => Math.min(1, v / Math.max(1, barra?.alvo ?? 1));

  return (
    <div
      data-fase={fase}
      className="relative flex min-h-full flex-col items-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center"
      // tocar em qualquer lugar (ou Enter no botão ainda escondido) pula
      onClickCapture={(e) => {
        if (fase >= FIM) return;
        e.preventDefault();
        e.stopPropagation();
        pular();
      }}
    >
      <canvas
        ref={canvas}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-10 size-full"
      />

      <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center">
        <p className={cn("relative z-20 text-base text-[#FFD531]", entra(2))}>{festa.chamada}</p>

        <div
          ref={palco}
          className="relative my-6 grid size-[min(14rem,32dvh)] place-items-center"
        >
          {aceso && forca !== "inicial" && (
            <>
              <Raios className="cq-raios size-[190%] opacity-15" />
              {forca === "lendaria" && (
                <Raios className="cq-raios-volta size-[250%] opacity-[0.07]" />
              )}
            </>
          )}
          {aceso && !parado && (
            <>
              <span aria-hidden className="cq-anel absolute inset-0 rounded-full border-8 border-[#FFD531]" />
              {grande && (
                <span aria-hidden className="cq-anel cq-anel-2 absolute inset-0 rounded-full border-4 border-white" />
              )}
            </>
          )}
          <div
            className={cn(
              "relative grid size-full place-items-center",
              !parado && fase === 0 && "cq-chega",
              !parado && fase === 1 && "cq-treme",
              aceso && !parado && "cq-estoura"
            )}
            // o tremor dura o que o roteiro reserva para a antecipação
            style={{ "--cq-treme-ms": `${ROTEIRO[forca][1] - ROTEIRO[forca][0]}ms` } as CSSProperties}
          >
            <span aria-hidden className="absolute inset-0 rounded-full bg-[#474747]" />
            <span
              aria-hidden
              className={cn(
                "absolute inset-0 rounded-full bg-[#FFF4C2] transition-opacity duration-200",
                aceso ? "opacity-100" : "opacity-0"
              )}
            />
            <span
              className={cn(
                "absolute grid place-items-center transition-opacity duration-150",
                aceso && "opacity-0"
              )}
            >
              <ConquistaEmblema
                glifo={festa.glifo}
                tom={festa.tom}
                size={176}
                sizeClassName="size-[min(11rem,25dvh)]!"
                estado="futuro"
              />
            </span>
            {/* só monta no estouro: assim o movimento do selo é visto */}
            {aceso && (
              <span className="relative grid place-items-center">
                <ConquistaEmblema
                  glifo={festa.glifo}
                  tom={festa.tom}
                  size={176}
                  sizeClassName="size-[min(11rem,25dvh)]!"
                  movimento="vivo"
                />
              </span>
            )}
          </div>
          {grande && aceso && (
            <span aria-hidden className="cq-liza absolute -right-3 -bottom-2 z-20">
              <LizaBlob tamanho={64} estado="pronto" seguirCursor={false} />
            </span>
          )}
        </div>

        <Base.Title
          className={cn(
            "relative z-20 text-[2rem] leading-tight font-semibold tracking-tight text-balance",
            entra(3)
          )}
        >
          {festa.titulo}
        </Base.Title>
        <Base.Description
          className={cn("relative z-20 mt-2 max-w-xs text-base text-pretty text-white/80", entra(4))}
        >
          {festa.frase}
        </Base.Description>

        {barra && (
          <div className={cn("relative z-20 mt-6 w-full max-w-xs", entra(5))}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-left text-white/80">{barra.rotulo}</span>
              <span className="shrink-0 font-semibold tabular-nums">
                {barra.atual} de {barra.alvo}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${barra.rotulo}: ${barra.atual} de ${barra.alvo}`}
              aria-valuemin={0}
              aria-valuemax={barra.alvo}
              aria-valuenow={barra.atual}
              className="mt-2 h-3 overflow-hidden rounded-full bg-white/15"
            >
              <div
                className="h-full origin-left rounded-full bg-[#FFD531] transition-transform delay-200 duration-700 ease-[cubic-bezier(0.34,1.3,0.64,1)]"
                style={{
                  transform: `scaleX(${pct(fase >= 5 ? barra.atual : (festa.barraDe ?? barra.atual))})`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      <div className={cn("relative z-20 flex w-full max-w-sm flex-col gap-2", entra(FIM))}>
        <Button ref={botao} size="lg" className="min-h-12 w-full text-base" onClick={aoContinuar}>
          Continuar
        </Button>
        {aoMostrar && mostra !== "feito" && (
          <Button
            variant="ghost"
            className="min-h-11 w-full text-white hover:bg-white/10 hover:text-white"
            disabled={mostra === "indo"}
            onClick={async () => {
              setMostra("indo");
              setMostra((await aoMostrar(festa)) ? "feito" : "nao");
            }}
          >
            Mostrar no perfil
          </Button>
        )}
        {mostra === "feito" && (
          <p role="status" className="grid min-h-11 place-items-center text-sm text-white/80">
            Está no seu perfil.
          </p>
        )}
        {restantes > 0 && (
          <Button
            variant="ghost"
            className="min-h-11 w-full text-white/80 hover:bg-white/10 hover:text-white"
            onClick={aoVerOutras}
          >
            {restantes === 1 ? "Ver mais 1 conquista" : `Ver mais ${restantes} conquistas`}
          </Button>
        )}
      </div>
    </div>
  );
}

function Fila({
  festas,
  fechar,
  aoMostrar,
  botao,
}: {
  botao: RefObject<HTMLButtonElement | null>;
  festas: FestaNova[];
  fechar: () => void;
  aoMostrar?: (festa: FestaNova) => Promise<boolean>;
}) {
  const [i, setI] = useState(0);
  const festa = festas[Math.min(i, festas.length - 1)];
  return (
    <Cena
      key={festa.chave}
      botao={botao}
      focar={i > 0}
      festa={festa}
      restantes={festas.length - 1 - i}
      aoContinuar={fechar}
      aoVerOutras={() => setI(i + 1)}
      aoMostrar={festa.chaveSelo ? aoMostrar : undefined}
    />
  );
}

/** `festas` já vem da mais rara para a mais comum. */
export function Comemoracao({
  festas,
  aberta,
  aoFechar,
  aoMostrar,
}: {
  festas: FestaNova[];
  aberta: boolean;
  aoFechar: () => void;
  aoMostrar?: (festa: FestaNova) => Promise<boolean>;
}) {
  const botao = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={aberta} onOpenChange={(o) => !o && aoFechar()}>
      <Base.Portal>
        <Base.Popup
          // o foco vai para "Continuar" desde o primeiro quadro
          initialFocus={botao}
          className="fixed inset-0 z-[60] overflow-x-hidden overflow-y-auto bg-[#2b2b2b] text-white outline-none duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
        >
          {festas.length > 0 && (
            <Fila botao={botao} festas={festas} fechar={aoFechar} aoMostrar={aoMostrar} />
          )}
        </Base.Popup>
      </Base.Portal>
    </Dialog>
  );
}
