"use client";

// DicaLiza: a fala dentro do formulário ou modal. Nunca há véu aqui, nem
// foco roubado; ela nasce com o formulário pra não empurrar o que se digita.

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import {
  guiaParaAbrir,
  GUIAS,
  type FatosGuia,
  type GuiaId,
  type RastroGuia,
} from "@/lib/guia-liza";
import { cn } from "@/lib/utils";
import {
  acompanharFala,
  contarFala,
  dispensarFala,
  lerMemoriaDe,
  novoRastro,
  semAuto,
  useLoja,
} from "./loja";

// o slot já tem o tamanho dela: nada pula quando o rosto chega
const LizaBlob = dynamic(
  () => import("@/components/liza/liza-blob").then((m) => m.LizaBlob),
  { ssr: false }
);

type GuiaDeFala =
  | "agendar"
  | "registrar"
  | "apoio"
  | "horarios"
  | "jovem-agendar"
  | "jovem-avaliar"
  | "jovem-ajuda";

export function DicaLiza({
  guia,
  parada = "1",
  fatos,
  className,
}: {
  guia: GuiaDeFala;
  /** passo do formulário (só o `registrar` tem mais de um: "1" a "3") */
  parada?: string;
  /** somados aos que a página declarou em GuiaAoChegar */
  fatos?: FatosGuia;
  className?: string;
}) {
  const { contexto, chegada, armadas, lidas } = useLoja();
  const dados = { ...chegada?.fatos, ...fatos };
  const texto = GUIAS[guia].paradas.find((p) => p.chave === parada)?.texto;
  const visivel =
    !!contexto &&
    !!texto &&
    !lidas.includes(`${guia}:${parada}`) &&
    (armadas.includes(guia as GuiaId) ||
      (!semAuto() &&
        !!guiaParaAbrir({
          guia,
          parada,
          fatos: dados,
          memoria: lerMemoriaDe(contexto),
          demo: contexto.demo,
        })));

  useEffect(() => (visivel ? contarFala() : undefined), [visivel]);

  // uma abertura por vida do formulário, mesmo com vários passos
  const rastro = useRef<RastroGuia | null>(null);
  const soltar = useRef<(() => void) | undefined>(undefined);
  const saida = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pedida = armadas.includes(guia as GuiaId);
  useEffect(() => {
    if (!visivel) return;
    if (!rastro.current) {
      rastro.current = novoRastro(
        guia,
        GUIAS[guia].paradas.map((p) => p.chave),
        pedida ? "pedido" : "auto"
      );
      soltar.current = acompanharFala(guia, rastro.current);
    }
    rastro.current.chegar(parada);
  }, [visivel, guia, parada, pedida]);
  // o formulário fechou antes do fim. No tick seguinte por causa do
  // StrictMode, que desmonta e monta de novo na hora
  useEffect(() => {
    clearTimeout(saida.current);
    return () => {
      saida.current = setTimeout(() => {
        rastro.current?.pular();
        soltar.current?.();
      });
    };
  }, []);

  if (!visivel) return null;
  return (
    <div
      role="note"
      aria-label="Dica da Liza"
      data-guia-dica={guia}
      className={cn(
        "flex animate-in flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-xl border border-[var(--destaque-borda)] bg-[var(--destaque-suave)] p-3 text-foreground duration-200 fade-in-0 sm:flex-nowrap",
        className
      )}
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center">
        <LizaBlob tamanho={40} estado="atento" />
      </span>
      <p className="min-w-0 flex-1 basis-52 text-sm leading-relaxed text-pretty">
        {texto(dados)}
      </p>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="min-h-11 bg-background md:pointer-fine:min-h-9"
        onClick={(e) => {
          // o botão some consigo: o foco fica no formulário, não no nada
          e.currentTarget
            .closest<HTMLElement>("[role=dialog],main")
            ?.focus({ preventScroll: true });
          if (parada === GUIAS[guia].paradas.at(-1)?.chave)
            rastro.current?.concluir();
          dispensarFala(guia, parada);
        }}
      >
        Entendi
      </Button>
    </div>
  );
}
