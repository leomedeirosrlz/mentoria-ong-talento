"use client";

import { useMovimentoReduzido } from "./use-movimento-reduzido";

import { Button } from "@/components/ui/button";
import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookmarkSimple, Check, X } from "@phosphor-icons/react";
import type { RetroDemoDados } from "./fixtures-demo";

interface Props {
  dados: RetroDemoDados;
  guardadosPrivados: string[];
  onToggleGuardarPrivado: (id: string) => void;
  onRipple: (x: number, y: number, forca?: number) => void;
}

const CURVA = [0.22, 0.8, 0.2, 1] as const;

export function CenaCombinados({
  dados,
  guardadosPrivados,
  onToggleGuardarPrivado,
  onRipple,
}: Props) {
  const baralho = [
    ...dados.combinados.filter((c) => c.status === "feito"),
    ...dados.combinados.filter((c) => c.status === "em_aberto"),
  ];
  const [indice, setIndice] = useState(0);
  const [sentido, setSentido] = useState(1);
  const [revelados, setRevelados] = useState<string[]>([]);
  const lista = useRef<HTMLDialogElement>(null);
  const arrastou = useRef(false);
  const reduzido = useMovimentoReduzido();
  const atual = baralho[indice];
  if (!atual) return null;
  const feito = atual.status === "feito";
  const revelado = revelados.includes(atual.id);
  const guardado = guardadosPrivados.includes(atual.id);

  const folhear = (delta: number) => {
    if (baralho.length < 2) return;
    setSentido(Math.sign(delta));
    setIndice((i) => (i + delta + baralho.length) % baralho.length);
    onRipple(0.53, 0.51, 0.4);
  };
  const marcar = () => {
    if (arrastou.current) return;
    if (feito)
      setRevelados((prev) =>
        prev.includes(atual.id)
          ? prev.filter((id) => id !== atual.id)
          : [...prev, atual.id],
      );
    else onToggleGuardarPrivado(atual.id);
    onRipple(0.62, 0.55);
  };

  return (
    <section
      aria-label="Os combinados"
      className="relative flex h-full flex-col items-center justify-center px-6 text-center"
    >
      <h2 className="mb-[clamp(1.4rem,5dvh,3rem)] max-w-[20rem] text-[clamp(1.45rem,5.4vw,2.4rem)] leading-[1.08] tracking-[-.04em] text-balance">
        {feito ? (
          <>
            Lembra desse{" "}
            <em className="[font-family:Georgia,serif]">combinado?</em>
          </>
        ) : (
          <>
            Leva esse combinado{" "}
            <em className="[font-family:Georgia,serif]">com você?</em>
          </>
        )}
      </h2>
      <div className="relative w-[min(76vw,22rem)] [perspective:950px]">
        {baralho.length > 1 && (
          <>
            <span
              aria-hidden="true"
              className="absolute inset-[3%_1%_-1%] translate-y-1 rotate-[-6deg] border border-[#8b749c]/40 bg-[#b497c2]"
            />
            <span
              aria-hidden="true"
              className="absolute inset-[1%_0] translate-x-1 rotate-[3deg] border border-[#8b749c]/35 bg-[#eee3cf]"
            />
          </>
        )}
        <AnimatePresence mode="popLayout" initial={false} custom={sentido}>
          <motion.button
            key={atual.id}
            type="button"
            data-no-story-tap="true"
            drag={baralho.length > 1 ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={reduzido ? 0 : 0.38}
            dragMomentum={false}
            onPointerDown={() => {
              arrastou.current = false;
            }}
            onDragStart={() => {
              arrastou.current = true;
            }}
            onDragEnd={(_, { offset, velocity }) => {
              const distancia = Math.abs(offset.x);
              if (
                distancia > Math.abs(offset.y) * 1.2 &&
                (distancia > 38 ||
                  (distancia > 16 && Math.abs(velocity.x) > 300))
              )
                folhear(offset.x < 0 ? 1 : -1);
            }}
            onClick={marcar}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                e.preventDefault();
                folhear(e.key === "ArrowRight" ? 1 : -1);
              }
            }}
            initial={reduzido ? false : "chega"}
            animate="repouso"
            exit="sai"
            custom={sentido}
            variants={{
              chega: (s: number) => ({ opacity: 0, x: s * 20, rotate: s * 4 }),
              repouso: { opacity: 1, x: 0, rotate: -1.1 },
              sai: (s: number) => ({
                opacity: 0,
                x: reduzido ? 0 : -s * 68,
                rotate: reduzido ? 0 : -s * 7,
              }),
            }}
            transition={{ duration: reduzido ? 0 : 0.27, ease: CURVA }}
            aria-pressed={feito ? revelado : guardado}
            aria-label={`${atual.titulo}. ${feito ? (revelado ? "Concluído na mentoria" : "Virar ficha") : guardado ? "Remover da lembrança privada" : "Guardar na lembrança privada"}`}
            className="relative flex min-h-[clamp(10.5rem,26dvh,15.4rem)] w-full touch-none flex-col justify-between overflow-hidden rounded-[2px] bg-[#fbf4e3] p-[clamp(1.25rem,4.8vw,2.1rem)] text-left text-[#302636] shadow-[0_13px_32px_-16px_#34203c80]"
          >
            <span className="flex items-center justify-between font-mono text-[.64rem] tracking-[.1em] uppercase">
              <span>{atual.registradoEm}</span>
              <span
                aria-hidden="true"
                className="h-px w-9 bg-current opacity-45"
              />
            </span>
            <span className="my-4 text-[clamp(1.55rem,6.6vw,2.65rem)] leading-[1.05] font-medium tracking-[-.05em] text-balance">
              {atual.titulo}
            </span>
            <span className="inline-flex items-center gap-2 text-xs font-medium">
              {feito ? (
                revelado ? (
                  <>
                    <Check size={18} weight="bold" /> Feito na mentoria
                  </>
                ) : (
                  "Toque para virar"
                )
              ) : (
                <>
                  <BookmarkSimple
                    size={17}
                    weight={guardado ? "fill" : "regular"}
                  />
                  {guardado
                    ? "Guardado só para mim"
                    : "Em aberto · guardar para mim"}
                </>
              )}
            </span>
            <motion.span
              aria-hidden="true"
              initial={false}
              animate={{ scale: revelado || guardado ? 0.4 : 1 }}
              transition={{ duration: reduzido ? 0 : 0.32, ease: CURVA }}
              className="absolute right-0 bottom-0 size-10 origin-bottom-right bg-[linear-gradient(135deg,transparent_48%,#d7c9b4_50%,#ece0c7_84%,#aa8caa_85%)]"
            />
          </motion.button>
        </AnimatePresence>
      </div>
      {baralho.length > 1 && (
        <div className="mt-[clamp(1.15rem,4dvh,2.5rem)] flex items-center gap-4 text-sm">
          <span>Deslize a ficha para folhear.</span>
          <Button
            variant={null}
            size={null}
            type="button"
            aria-label="Ver todos os combinados"
            aria-haspopup="dialog"
            onClick={() => lista.current?.showModal()}
            className="min-h-11 min-w-11 font-mono text-xs underline decoration-current/45 underline-offset-4"
          >
            {indice + 1} / {baralho.length}
          </Button>
        </div>
      )}
      <dialog
        ref={lista}
        aria-label="Todos os combinados"
        data-no-story-tap="true"
        data-scroll-local=""
        className="fixed inset-0 m-auto max-h-[80dvh] w-[min(88vw,25rem)] overflow-y-auto rounded-md bg-[#fbf4e3] p-5 text-left text-[#302636] backdrop:bg-[#24162d]/65"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-medium">Seus combinados</h3>
          <Button
            variant={null}
            size={null}
            type="button"
            aria-label="Fechar lista de combinados"
            onClick={() => lista.current?.close()}
            className="grid size-11 place-items-center"
          >
            <X size={19} />
          </Button>
        </div>
        <ul>
          {baralho.map((item, i) => (
            <li
              key={item.id}
              className="border-b border-current/20 last:border-0"
            >
              <Button
                variant={null}
                size={null}
                type="button"
                onClick={() => {
                  setSentido(i < indice ? -1 : 1);
                  setIndice(i);
                  lista.current?.close();
                }}
                className="flex min-h-12 w-full items-center justify-between gap-4 py-3 text-left whitespace-normal text-sm"
              >
                <span>{item.titulo}</span>
                <span className="shrink-0 font-mono text-[.65rem]">
                  {item.status === "feito" ? "feito" : "em aberto"}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      </dialog>
    </section>
  );
}
