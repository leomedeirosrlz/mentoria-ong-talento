"use client";

import { useMovimentoReduzido } from "./use-movimento-reduzido";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { motion } from "motion/react";
import {
  ArrowDown,
  Check,
  ShareNetwork,
  SlidersHorizontal,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  imprimirCartaz,
  TIRAGENS,
  type PreferenciasCartaz,
} from "./cartaz-impresso";
import type { EncontroRetroDemo, RetroDemoDados } from "./fixtures-demo";
import styles from "./cartaz.module.css";

interface Props {
  dados: RetroDemoDados;
  lembrancaEscolhida: EncontroRetroDemo | null;
  onMudarLembranca: (encontro: EncontroRetroDemo | null) => void;
  preferencias: PreferenciasCartaz;
  onAjustar: (valores: Partial<PreferenciasCartaz>) => void;
  onRipple: (x: number, y: number, forca?: number) => void;
}

type Grupo = "Formato" | "Destaque" | "Encontro" | "Privacidade";

function baixar(arquivo: File) {
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement("a");
  link.href = url;
  link.download = arquivo.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Opcao({
  texto,
  ativa,
  onClick,
}: {
  texto: string;
  ativa: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant={null}
      size={null}
      aria-pressed={ativa}
      onClick={onClick}
      className={styles.opcao}
    >
      {ativa && <Check size={13} aria-hidden />}
      {texto}
    </Button>
  );
}

export function CenaCardFinal({
  dados,
  lembrancaEscolhida,
  onMudarLembranca,
  preferencias,
  onAjustar,
  onRipple,
}: Props) {
  const [ajustes, setAjustes] = useState(false);
  const [grupo, setGrupo] = useState<Grupo>("Formato");
  const [falhou, setFalhou] = useState(false);
  const reducao = useMovimentoReduzido();
  const canvas = useRef<HTMLCanvasElement>(null);
  const prova = useRef<HTMLCanvasElement>(null);
  const corImpressa = useRef<number | null>(null);
  const abrir = useRef<HTMLButtonElement>(null);
  const arquivo = useRef<Promise<File | null> | null>(null);
  const inicio = useRef<{ id: number; x: number; y: number } | null>(null);
  const arrastou = useRef(false);
  const paleta = TIRAGENS[preferencias.tiragem];
  const quadrado = preferencias.formato === "1:1";
  const encontro = dados.comecando ? dados.encontros[0] : lembrancaEscolhida;
  const visivel = preferencias.lembranca && encontro;
  const destaque =
    preferencias.destaque === "lembranca" && !visivel
      ? "horas"
      : preferencias.destaque;
  const titulo = dados.comecando
    ? "Meu primeiro encontro no Realiza"
    : "Meu ano no Realiza";

  useLayoutEffect(() => {
    const folha = canvas.current;
    if (!folha) return;
    let atual = true;
    let passagem: Animation | null = null;
    const anterior = prova.current;
    if (
      anterior &&
      !reducao &&
      corImpressa.current !== null &&
      corImpressa.current !== preferencias.tiragem
    ) {
      anterior.width = folha.width;
      anterior.height = folha.height;
      anterior.getContext("2d")?.drawImage(folha, 0, 0);
      anterior.style.visibility = "visible";
      passagem = anterior.animate(
        [
          { clipPath: "polygon(0 0, 126% 0, 106% 100%, 0 100%)" },
          { clipPath: "polygon(0 0, 0% 0, -22% 100%, 0 100%)" },
        ],
        { duration: 360, easing: "cubic-bezier(.42,0,.2,1)", fill: "forwards" },
      );
      passagem.onfinish = () => {
        anterior.style.visibility = "hidden";
      };
    }
    corImpressa.current = preferencias.tiragem;
    function desenhar() {
      if (!atual || !folha) return;
      const ok = imprimirCartaz(folha, dados, lembrancaEscolhida, preferencias);
      setFalhou(!ok);
      if (!ok) {
        arquivo.current = null;
        return;
      }
      const base = dados.comecando
        ? "meu-primeiro-encontro"
        : "meu-ano-no-realiza";
      const nome = base + "-" + preferencias.formato.replace(":", "x") + ".png";
      arquivo.current = new Promise((resolve) =>
        folha.toBlob(
          (blob) =>
            resolve(
              blob ? new File([blob], nome, { type: "image/png" }) : null,
            ),
          "image/png",
        ),
      );
    }
    desenhar();
    if (document.fonts?.status === "loading")
      void document.fonts.ready.then(desenhar);
    return () => {
      atual = false;
      passagem?.cancel();
      if (anterior) {
        anterior.style.visibility = "hidden";
        anterior.width = 1;
        anterior.height = 1;
      }
    };
  }, [dados, lembrancaEscolhida, preferencias, reducao]);

  const fechar = useCallback(() => {
    setAjustes(false);
    abrir.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!ajustes) return;
    const escapar = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        fechar();
      }
    };
    document.addEventListener("keydown", escapar, true);
    return () => document.removeEventListener("keydown", escapar, true);
  }, [ajustes, fechar]);

  const mudarCor = (sentido: number) => {
    onAjustar({
      tiragem:
        (preferencias.tiragem + sentido + TIRAGENS.length) % TIRAGENS.length,
    });
    onRipple(0.52, 0.55, 0.45);
  };
  const salvar = async (compartilhar: boolean) => {
    try {
      const png = await arquivo.current;
      if (!png) {
        toast.error("Não foi possível gerar a imagem do cartaz.");
        return;
      }
      if (compartilhar && navigator.canShare?.({ files: [png] })) {
        await navigator.share({ title: titulo, files: [png] });
        return;
      }
      baixar(png);
      toast.success(
        compartilhar
          ? "PNG salvo para você compartilhar."
          : "Cartaz salvo em PNG.",
      );
    } catch (erro) {
      if (erro instanceof Error && erro.name === "AbortError") return;
      toast.error("Não foi possível salvar a imagem. Tente de novo.");
    }
  };

  const grupos: Grupo[] = ["Formato"];
  if (!dados.comecando) grupos.push("Destaque");
  if (dados.encontros.length > 1) grupos.push("Encontro");
  grupos.push("Privacidade");
  const legenda = dados.comecando
    ? titulo
    : `${dados.encontrosRealizados} encontros, ${dados.horasEmDupla} horas em dupla`;
  const indiceEncontro = Math.max(
    0,
    dados.encontros.findIndex((item) => item.numero === encontro?.numero),
  );

  return (
    <section
      aria-label="O card da retrospectiva"
      className={styles.palco}
      data-ajustes={ajustes}
    >
      <div className={styles.area}>
        <motion.button
          type="button"
          layoutId="moldura-lembranca"
          data-moldura-cartaz="true"
          data-no-story-tap="true"
          aria-keyshortcuts="ArrowLeft ArrowRight Enter Space"
          aria-label={`Cartaz. ${legenda}.${visivel ? " Encontro " + visivel.numero + ", " + visivel.tema + "." : ""} Edição ${paleta.nome}. Toque ou use as setas para mudar a cor.`}
          className={styles.moldura}
          style={
            {
              "--formato": quadrado ? "1" : ".5625",
              backgroundColor: paleta.papel,
            } as CSSProperties
          }
          transition={{
            layout: {
              duration: reducao ? 0 : 0.48,
              ease: [0.28, 0.02, 0.16, 1],
            },
          }}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            inicio.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            arrastou.current = false;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            const g = inicio.current;
            if (!g || e.pointerId !== g.id) return;
            inicio.current = null;
            const dx = e.clientX - g.x,
              dy = e.clientY - g.y;
            arrastou.current = Math.hypot(dx, dy) > 10;
            if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.2)
              mudarCor(dx < 0 ? 1 : -1);
          }}
          onLostPointerCapture={(e) => {
            if (inicio.current?.id === e.pointerId) {
              inicio.current = null;
              arrastou.current = true;
            }
          }}
          onPointerCancel={() => {
            inicio.current = null;
            arrastou.current = true;
          }}
          onClick={(e) => {
            if (e.detail === 0 || !arrastou.current) mudarCor(1);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              mudarCor(e.key === "ArrowLeft" ? -1 : 1);
            }
          }}
        >
          <canvas
            ref={canvas}
            aria-hidden="true"
            className="block h-full w-full"
          />
          <canvas
            ref={prova}
            width={1}
            height={1}
            aria-hidden="true"
            className="pointer-events-none invisible absolute inset-0 h-full w-full"
          />
          {falhou && (
            <span className="absolute inset-0 grid place-items-center px-5 text-[#263226]">
              {legenda}
            </span>
          )}
        </motion.button>
      </div>

      <footer className={styles.rodape} data-no-story-tap="true">
        {ajustes ? (
          <div
            className={styles.editor}
            data-ajuste-aberto="true"
            data-capture-drag="true"
            data-scroll-local=""
          >
            <div
              role="tablist"
              aria-label="Ajustes do cartaz"
              className={styles.grupos}
            >
              {grupos.map((item, i) => (
                <Button
                  key={item}
                  variant={null}
                  size={null}
                  type="button"
                  role="tab"
                  id={`retro-aba-${item}`}
                  aria-selected={grupo === item}
                  aria-controls="retro-opcoes"
                  tabIndex={grupo === item ? 0 : -1}
                  className={styles.grupo}
                  onClick={() => setGrupo(item)}
                  onKeyDown={(e) => {
                    const teclas = ["ArrowRight", "ArrowLeft", "Home", "End"];
                    if (!teclas.includes(e.key)) return;
                    e.preventDefault();
                    const proximo =
                      e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? grupos.length - 1
                          : (i +
                              (e.key === "ArrowRight" ? 1 : -1) +
                              grupos.length) %
                            grupos.length;
                    setGrupo(grupos[proximo]);
                    document
                      .getElementById(`retro-aba-${grupos[proximo]}`)
                      ?.focus();
                  }}
                >
                  {item}
                </Button>
              ))}
            </div>
            <div
              role="tabpanel"
              id="retro-opcoes"
              aria-labelledby={`retro-aba-${grupo}`}
              className={styles.opcoes}
            >
              {grupo === "Formato" && (
                <>
                  {(["9:16", "1:1"] as const).map((f) => (
                    <Opcao
                      key={f}
                      texto={f === "9:16" ? "Story 9:16" : "Quadrado 1:1"}
                      ativa={preferencias.formato === f}
                      onClick={() => onAjustar({ formato: f })}
                    />
                  ))}
                </>
              )}
              {grupo === "Destaque" && (
                <>
                  {visivel && (
                    <Opcao
                      texto="Lembrança"
                      ativa={destaque === "lembranca"}
                      onClick={() => onAjustar({ destaque: "lembranca" })}
                    />
                  )}
                  <Opcao
                    texto="Encontros"
                    ativa={destaque === "encontros"}
                    onClick={() => onAjustar({ destaque: "encontros" })}
                  />
                  <Opcao
                    texto="Horas"
                    ativa={destaque === "horas"}
                    onClick={() => onAjustar({ destaque: "horas" })}
                  />
                </>
              )}
              {grupo === "Encontro" && (
                <label className={styles.selecaoEncontro}>
                  <span>
                    {encontro
                      ? `${encontro.numero}. ${encontro.tema}`
                      : "Escolha um encontro"}
                  </span>
                  <input
                    type="range"
                    aria-label="Encontro no cartaz"
                    min={encontro ? 1 : 0}
                    max={dados.encontros.length}
                    value={encontro ? indiceEncontro + 1 : 0}
                    onChange={(e) => {
                      const novo =
                        dados.encontros[Number(e.currentTarget.value) - 1];
                      if (novo) {
                        onMudarLembranca(novo);
                        onAjustar({ lembranca: true, destaque: "lembranca" });
                      }
                    }}
                    aria-valuetext={encontro?.tema || "Nenhum selecionado"}
                  />
                </label>
              )}
              {grupo === "Privacidade" && (
                <>
                  <Opcao
                    texto={preferencias.nome ? "Nome visível" : "Nome oculto"}
                    ativa={preferencias.nome}
                    onClick={() => onAjustar({ nome: !preferencias.nome })}
                  />
                  {encontro && (
                    <Opcao
                      texto={
                        preferencias.lembranca
                          ? "Lembrança visível"
                          : "Lembrança oculta"
                      }
                      ativa={preferencias.lembranca}
                      onClick={() =>
                        onAjustar({ lembranca: !preferencias.lembranca })
                      }
                    />
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className={styles.edicoes}>
            <span>Deslize o cartaz para mudar a cor</span>
            <span aria-hidden="true" className="flex gap-1">
              {TIRAGENS.map((t, i) => (
                <i
                  key={t.nome}
                  className="size-1.5 rounded-full border border-current"
                  style={{
                    backgroundColor:
                      i === preferencias.tiragem
                        ? "currentColor"
                        : "transparent",
                  }}
                />
              ))}
            </span>
          </div>
        )}
        <div className={styles.acoes}>
          <Button
            variant={null}
            size={null}
            disabled={falhou}
            onClick={() => void salvar(false)}
            aria-label={`Salvar PNG ${preferencias.formato}`}
            className={styles.salvar}
          >
            <ArrowDown size={19} aria-hidden /> Salvar cartaz
          </Button>
          <Button
            variant={null}
            size={null}
            disabled={falhou}
            aria-label="Compartilhar retrospectiva"
            title="Compartilhar"
            onClick={() => void salvar(true)}
            className={styles.icone}
          >
            <ShareNetwork size={19} aria-hidden />
          </Button>
          <Button
            variant={null}
            size={null}
            ref={abrir}
            aria-label={ajustes ? "Fechar ajustes" : "Abrir ajustes"}
            title="Ajustes"
            aria-expanded={ajustes}
            onClick={() => {
              if (ajustes) fechar();
              else {
                setAjustes(true);
                requestAnimationFrame(() =>
                  document
                    .getElementById(`retro-aba-${grupo}`)
                    ?.focus({ preventScroll: true }),
                );
              }
            }}
            className={styles.icone}
          >
            {ajustes ? (
              <X size={19} aria-hidden />
            ) : (
              <SlidersHorizontal size={19} aria-hidden />
            )}
          </Button>
        </div>
      </footer>
    </section>
  );
}
