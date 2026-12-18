"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";

export interface CaixaOrigemRetro {
  top: number;
  right: number;
  bottom: number;
  left: number;
  radius: number;
}

type FaseTransicao = "ociosa" | "expandindo" | "revelando" | "fechando";

interface EstadoTransicao {
  fase: FaseTransicao;
  caixa: CaixaOrigemRetro | null;
  destino: string | null;
  origem: string | null;
  reduzido: boolean;
}

interface ContextoTransicaoRetro {
  fase: FaseTransicao;
  origem: string | null;
  abrirRetrospectiva: (params: {
    elemento: HTMLElement;
    href: string;
  }) => void;
  sinalizarPalcoPronto: () => void;
  fecharRetrospectiva: (fallbackHref: string) => void;
}

const Contexto = createContext<ContextoTransicaoRetro | null>(null);

const CURVA_EXPANSAO = [0.22, 0.86, 0.24, 1] as const;
const DURACAO_EXPANSAO_MS = 560;
const DURACAO_CROSSFADE_MS = 520;
const DURACAO_FECHAR_MS = 240;
const DURACAO_REDUZIDO_MS = 140;

function calcularInset(caixa: CaixaOrigemRetro): string {
  if (typeof window === "undefined") return "inset(0px 0px 0px 0px round 0px)";
  const vw = Math.max(1, window.innerWidth);
  const vh = Math.max(1, window.innerHeight);
  const t = Math.max(0, Math.round(caixa.top));
  const r = Math.max(0, Math.round(vw - caixa.right));
  const b = Math.max(0, Math.round(vh - caixa.bottom));
  const l = Math.max(0, Math.round(caixa.left));
  const raio = Math.max(0, Math.round(caixa.radius));
  return `inset(${t}px ${r}px ${b}px ${l}px round ${raio}px)`;
}

function prefereMovimentoReduzido(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ProvedorTransicaoRetrospectiva({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [estado, setEstado] = useState<EstadoTransicao>({
    fase: "ociosa",
    caixa: null,
    destino: null,
    origem: null,
    reduzido: false,
  });

  const palcoProntoRef = useRef(false);
  const expansaoConcluidaRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const limparTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const agendar = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => limparTimers, [limparTimers]);

  const tentarRevelar = useCallback(() => {
    if (!palcoProntoRef.current || !expansaoConcluidaRef.current) return;
    setEstado((atual) =>
      atual.fase === "expandindo" ? { ...atual, fase: "revelando" } : atual,
    );
    agendar(() => {
      setEstado((atual) =>
        atual.fase === "revelando"
          ? { ...atual, fase: "ociosa", caixa: null, destino: null }
          : atual,
      );
    }, prefereMovimentoReduzido() ? DURACAO_REDUZIDO_MS + 40 : DURACAO_CROSSFADE_MS + 40);
  }, [agendar]);

  const abrirRetrospectiva = useCallback(
    ({ elemento, href }: { elemento: HTMLElement; href: string }) => {
      limparTimers();
      const rect = elemento.getBoundingClientRect();
      const radius = parseFloat(getComputedStyle(elemento).borderTopLeftRadius) || 16;
      const origemAtual =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : "/";
      const reduzido = prefereMovimentoReduzido();

      palcoProntoRef.current = false;
      expansaoConcluidaRef.current = false;

      setEstado({
        fase: "expandindo",
        caixa: {
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          left: rect.left,
          radius,
        },
        destino: href,
        origem: origemAtual === href ? null : origemAtual,
        reduzido,
      });

      // Dispara a navegação após o primeiro frame de expansão para evitar corte seco.
      agendar(() => {
        router.push(href);
      }, reduzido ? 20 : 90);

      agendar(() => {
        expansaoConcluidaRef.current = true;
        tentarRevelar();
      }, reduzido ? DURACAO_REDUZIDO_MS : DURACAO_EXPANSAO_MS);

      // Watchdog defensivo: se a rota falhar ou for cancelada, devolve o controle.
      agendar(() => {
        setEstado((atual) =>
          atual.fase !== "ociosa"
            ? { ...atual, fase: "ociosa", caixa: null, destino: null }
            : atual,
        );
      }, 3200);
    },
    [agendar, limparTimers, router, tentarRevelar],
  );

  const sinalizarPalcoPronto = useCallback(() => {
    palcoProntoRef.current = true;
    tentarRevelar();
  }, [tentarRevelar]);

  const fecharRetrospectiva = useCallback(
    (fallbackHref: string) => {
      limparTimers();
      const reduzido = prefereMovimentoReduzido();
      const alvo = estado.origem || fallbackHref;
      setEstado((atual) => ({
        ...atual,
        fase: "fechando",
        caixa: null,
        reduzido,
      }));
      agendar(() => {
        router.push(alvo);
        agendar(() => {
          setEstado({
            fase: "ociosa",
            caixa: null,
            destino: null,
            origem: null,
            reduzido: false,
          });
        }, reduzido ? 60 : 180);
      }, reduzido ? 40 : DURACAO_FECHAR_MS);
    },
    [agendar, estado.origem, limparTimers, router],
  );

  // Limpa eventual overlay de fechamento se o usuário navegar pelo botão voltar do browser.
  useEffect(() => {
    if (estado.fase === "fechando" && !pathname.includes("retrospectiva")) {
      limparTimers();
      const id = window.setTimeout(() => {
        setEstado({
          fase: "ociosa",
          caixa: null,
          destino: null,
          origem: null,
          reduzido: false,
        });
      }, 120);
      return () => window.clearTimeout(id);
    }
  }, [estado.fase, limparTimers, pathname]);

  const valor = useMemo<ContextoTransicaoRetro>(
    () => ({
      fase: estado.fase,
      origem: estado.origem,
      abrirRetrospectiva,
      sinalizarPalcoPronto,
      fecharRetrospectiva,
    }),
    [
      estado.fase,
      estado.origem,
      abrirRetrospectiva,
      sinalizarPalcoPronto,
      fecharRetrospectiva,
    ],
  );

  const visivel = estado.fase !== "ociosa";
  const insetInicial =
    estado.caixa && !estado.reduzido
      ? calcularInset(estado.caixa)
      : "inset(0px 0px 0px 0px round 0px)";

  return (
    <Contexto.Provider value={valor}>
      {children}
      <AnimatePresence>
        {visivel && (
          <motion.div
            key="veu-retrospectiva"
            data-transicao-retro={estado.fase}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[120] overflow-hidden"
            style={{
              background:
                "radial-gradient(ellipse at 78% 52%, #294336 0%, #122521 43%, #101b1b 77%)",
              willChange: "clip-path, opacity",
            }}
            initial={
              estado.fase === "fechando"
                ? { opacity: 0, clipPath: "inset(0px 0px 0px 0px round 0px)" }
                : {
                    opacity: estado.reduzido ? 0 : 1,
                    clipPath: insetInicial,
                  }
            }
            animate={
              estado.fase === "expandindo"
                ? {
                    opacity: 1,
                    clipPath: "inset(0px 0px 0px 0px round 0px)",
                    transition: {
                      clipPath: {
                        duration: estado.reduzido ? 0 : DURACAO_EXPANSAO_MS / 1000,
                        ease: CURVA_EXPANSAO,
                      },
                      opacity: {
                        duration: estado.reduzido ? DURACAO_REDUZIDO_MS / 1000 : 0.14,
                        ease: "easeOut",
                      },
                    },
                  }
                : estado.fase === "revelando"
                  ? {
                      opacity: 0,
                      clipPath: "inset(0px 0px 0px 0px round 0px)",
                      transition: {
                        opacity: {
                          duration: estado.reduzido
                            ? DURACAO_REDUZIDO_MS / 1000
                            : DURACAO_CROSSFADE_MS / 1000,
                          ease: CURVA_EXPANSAO,
                        },
                      },
                    }
                  : {
                      opacity: 1,
                      clipPath: "inset(0px 0px 0px 0px round 0px)",
                      transition: {
                        opacity: {
                          duration: estado.reduzido
                            ? DURACAO_REDUZIDO_MS / 1000
                            : DURACAO_FECHAR_MS / 1000,
                          ease: "easeOut",
                        },
                      },
                    }
            }
            exit={{
              opacity: 0,
              transition: {
                duration: estado.reduzido ? 0.1 : 0.24,
                ease: "easeOut",
              },
            }}
          >
            <div
              className="absolute inset-0 opacity-[0.09]"
              style={{ backgroundImage: 'url("/demo/retrospectiva-grao.png")' }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </Contexto.Provider>
  );
}

export function useTransicaoRetrospectiva(): ContextoTransicaoRetro | null {
  return useContext(Contexto);
}
