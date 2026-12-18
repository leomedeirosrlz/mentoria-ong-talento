"use client";

import { useMovimentoReduzido } from "./use-movimento-reduzido";

import { Button } from "@/components/ui/button";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type WheelEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  animate,
  AnimatePresence,
  motion,
  useIsPresent,
  useMotionValue,
  motionValue,
  useTransform,
} from "motion/react";
import { BookOpen, X } from "@phosphor-icons/react";
import type { RetroBackend } from "@/lib/retrospectiva-shader/cena";
import type { InstanciaRetroShader } from "@/lib/retrospectiva-shader/engine";
import { vidroDaEtapa, TINTAS, type EtapaRetroId } from "./arte-edicao";
import { CARTAZ_INICIAL, type PreferenciasCartaz } from "./cartaz-impresso";
import { CenaCardFinal } from "./cena-card-final";
import {
  CenaAssuntos,
  CenaIntervalo,
  CenaPerfil,
  Preludio,
} from "./cenas-conversas";
import { CenaLiza } from "./cena-liza";
import { CenaCombinados } from "./cena-combinados";
import { CenaEncontrosHoras, marcosDoTempo } from "./cena-encontros-horas";
import { CenaEscolhaLembranca } from "./cena-escolha-lembranca";
import { CenaPrimeiraConversa } from "./cena-primeira-conversa";
import { CenaRodaVida } from "./cena-roda-vida";
import { medidaDeTempo, type EncontroStory, type DadosStories } from "@/lib/retrospectiva-stories";
import { IntroAbertura, type FaseAbertura } from "./intro-abertura";
import { ModoLinear } from "./modo-linear";
import { RetroShaderCanvas } from "./shader-canvas";
import { useTransicaoRetrospectiva } from "./transicao-retrospectiva";
import { TempoDaCena } from "./use-batida";
import { ritmoDaCena, useReproduzirCena } from "./relogio-da-edicao";
import styles from "./edicao.module.css";

const CURVA = [0.24, 0.78, 0.18, 1] as const;
const ALVO_PROPRIO =
  'button, a, input, select, textarea, summary, [role="button"], [role="slider"], [data-no-story-tap="true"]';
const NOMES: Record<EtapaRetroId, string> = {
  abertura: "Abertura",
  primeira_conversa: "A primeira conversa",
  intervalo: "Uma conversa puxou a outra",
  assuntos: "Os assuntos da dupla",
  perfil: "O perfil da dupla",
  encontros_horas: "Encontros e horas",
  combinados: "Os combinados",
  liza: "Um recado da Liza",
  roda: "Roda da Vida",
  escolha: "A lembrança que fica",
  card: "Seu cartaz",
  virada_capitulo: "Próximo capítulo",
};
function alvoProprio(alvo: EventTarget | null) {
  return alvo instanceof Element && Boolean(alvo.closest(ALVO_PROPRIO));
}

function Pagina({
  children,
  etapa,
  parado,
  direcao,
}: {
  children: ReactNode;
  etapa: EtapaRetroId;
  parado: boolean;
  direcao: 1 | -1;
}) {
  const presente = useIsPresent();
  // A chapa de fundo continua no lugar. Só o texto passa por sua máscara.
  return (
    <motion.div
      data-story={etapa}
      inert={!presente}
      aria-hidden={!presente}
      className="absolute inset-0"
      style={{
        "--retro-tinta": TINTAS[etapa].tinta,
        "--retro-texto": TINTAS[etapa].texto,
        color: TINTAS[etapa].texto,
        pointerEvents: presente ? "auto" : "none",
      } as CSSProperties}
      custom={direcao}
      variants={{
        entrada: (dir: number = 1) => ({
          opacity: parado ? 1 : 0,
          y: parado ? 0 : dir * 24,
          scale: parado ? 1 : 0.985,
        }),
        leitura: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: {
            duration: parado ? 0 : 0.36,
            delay: parado ? 0 : 0.05,
            ease: CURVA,
          },
        },
        saida: (dir: number = 1) => ({
          opacity: 0,
          y: parado ? 0 : dir * -18,
          scale: parado ? 1 : 0.985,
          transition: {
            duration: parado ? 0 : 0.22,
            ease: [0.4, 0, 1, 1],
          },
        }),
      }}
      initial="entrada"
      animate="leitura"
      exit="saida"
    >
      {children}
    </motion.div>
  );
}

interface Gesto {
  id: number;
  x: number;
  y: number;
  inicio: number;
  eixo: "x" | "y" | null;
}

export function StoriesPlayer({
  dados,
  forcarBackend = "auto",
  sairPara = "/demo",
  cenaInicial,
}: {
  dados: DadosStories;
  forcarBackend?: RetroBackend | "auto";
  sairPara?: string;
  cenaInicial?: string;
}) {
  const router = useRouter();
  const transicao = useTransicaoRetrospectiva();
  const sinalizarPalcoPronto = transicao?.sinalizarPalcoPronto;
  const fechandoTransicao = transicao?.fase === "fechando";
  const expandindoTransicao = transicao?.fase === "expandindo";
  const destinoSaida = transicao?.origem || sairPara;
  const palco = useRef<HTMLElement>(null);
  const shader = useRef<InstanciaRetroShader | null>(null);
  const medidaPalco = useRef({ left: 0, top: 0, width: 0, height: 0 });
  const esperaPressao = useRef<number | undefined>(undefined);
  const gesto = useRef<Gesto | null>(null);
  const suprimirClique = useRef(false);
  const rolagem = useRef({ ultima: -Infinity, total: 0, consumida: false });
  const ultimaTroca = useRef(-Infinity);
  const [fase, setFase] = useState<FaseAbertura>("formando");
  const [leitura, setLeitura] = useState(false);
  const [lembranca, setLembranca] = useState<EncontroStory | null>(null);
  const [preferencias, setPreferencias] =
    useState<PreferenciasCartaz>(CARTAZ_INICIAL);
  const parado = useMovimentoReduzido() || forcarBackend === "poster";
  const arraste = useMotionValue(0);
  const [segurando, setSegurando] = useState(false);
  const [pausaManual, setPausaManual] = useState(false);
  const fundoAtivo = !leitura && !segurando && !pausaManual && !expandindoTransicao;
  useEffect(() => {
    sinalizarPalcoPronto?.();
  }, [sinalizarPalcoPronto]);
  const definirShader = useCallback((instancia: InstanciaRetroShader | null) => {
    shader.current = instancia;
  }, []);

  useEffect(() => {
    return arraste.on("change", (valor) => {
      if (!parado && shader.current) {
        shader.current.atualizarDeslocamento(valor / 120);
      }
    });
  }, [arraste, parado]);

  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    const atualizarMedida = () => {
      const r = el.getBoundingClientRect();
      medidaPalco.current = { left: r.left, top: r.top, width: r.width, height: r.height };
    };
    atualizarMedida();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(atualizarMedida);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const etapas = useMemo<EtapaRetroId[]>(() => {
    const temLiza = Boolean(dados.atividade.liza || dados.atividade.destaque);
    const roteiro: EtapaRetroId[] = ["abertura", "primeira_conversa"];
    if (!dados.comecando) {
      roteiro.push("intervalo", "encontros_horas");
      if (dados.conversas.assuntos.length) roteiro.push("assuntos");
      if (dados.conversas.persona) roteiro.push("perfil");
    }
    if (dados.combinados.length) roteiro.push("combinados");
    if (dados.roda?.areas.length) roteiro.push("roda");
    if (temLiza) roteiro.push("liza");
    if (dados.encontros.length > 1) roteiro.push("escolha");
    return [...roteiro, "card"];
  }, [dados]);
  const [indice, setIndice] = useState(() => Math.max(0, etapas.findIndex(e => e === cenaInicial)));
  const [direcao, setDirecao] = useState<1 | -1>(1);
  const [jaAbriu, setJaAbriu] = useState(indice > 0);
  const etapa = etapas[indice];
  const relogio = useMemo(() => ({ etapa, tempo: motionValue(0) }), [etapa]);
  const duracao = ritmoDaCena(
    etapa,
    marcosDoTempo(medidaDeTempo(dados.minutosEmDupla)?.horas ?? 0).length,
    Boolean(dados.atividade.liza && dados.atividade.destaque),
    dados.roda?.areas.length,
  );
  const fracao = useTransform(relogio.tempo, [0, duracao], [0, 1]);
  const paleta = TINTAS[etapa];
  const cena = useMemo(
    () => vidroDaEtapa(etapa, dados.seed, dados.comecando),
    [etapa, dados.seed, dados.comecando],
  );
  const emRegistro = etapa === "abertura" && fase !== "convite";
  const ir = useCallback(
    (delta: number) => {
      const proximo = Math.max(0, Math.min(etapas.length - 1, indice + delta));
      const agora = performance.now();
      if (
        proximo === indice ||
        agora - ultimaTroca.current < (parado ? 100 : 370)
      )
        return;
      ultimaTroca.current = agora;
      setDirecao(delta < 0 ? -1 : 1);
      if (etapas[indice] === "abertura") setJaAbriu(true);
      if (etapas[proximo] === "abertura") setFase("convite");
      setIndice(proximo);
      palco.current?.focus({ preventScroll: true });
    },
    [etapas, indice, parado],
  );

  const avancar = useCallback(() => ir(1), [ir]);
  const sairDaPilha = useCallback(() => {
    // A cauda do gesto que lançou o último papel já pertence a essa passagem.
    rolagem.current = { ultima: performance.now(), total: 38, consumida: true };
    avancar();
  }, [avancar]);
  useReproduzirCena(
    relogio.tempo,
    duracao,
    parado || leitura || segurando || pausaManual || expandindoTransicao,
  );
  useEffect(() => {
    const soltarPausa = () => {
      window.clearTimeout(esperaPressao.current);
      setSegurando(false);
    };
    window.addEventListener("pointerup", soltarPausa);
    window.addEventListener("pointercancel", soltarPausa);
    window.addEventListener("blur", soltarPausa);
    return () => {
      window.clearTimeout(esperaPressao.current);
      window.removeEventListener("pointerup", soltarPausa);
      window.removeEventListener("pointercancel", soltarPausa);
      window.removeEventListener("blur", soltarPausa);
    };
  }, []);
  const temDialogo = useCallback(
    () =>
      Array.from(
        palco.current?.querySelectorAll(
          'dialog[open], [aria-modal="true"]:not([inert]), [data-ajuste-aberto="true"], [data-tema-aberto="true"]',
        ) ?? [],
      ).some(el => !el.closest("[hidden], [inert]")),
    [],
  );
  const trocarLeitura = (valor: boolean) => {
    setLeitura(valor);
    requestAnimationFrame(() => {
      if (valor)
        palco.current
          ?.querySelector<HTMLButtonElement>('[role="region"] button')
          ?.focus({ preventScroll: true });
      else
        palco.current
          ?.querySelector<HTMLButtonElement>('[aria-label="Modo leitura"]')
          ?.focus({ preventScroll: true });
    });
  };

  useEffect(() => {
    function teclar(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        temDialogo()
      )
        return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (leitura) trocarLeitura(false);
        else if (transicao) transicao.fecharRetrospectiva(sairPara);
        else router.push(destinoSaida);
        return;
      }
      if (leitura) return;
      const controleComSetas =
        e.target instanceof Element &&
        e.target.closest(
          'input, select, textarea, [contenteditable="true"], [role="slider"], [role="tab"]',
        );
      const ativacao = e.key === "Enter" || e.key === " ";
      if (controleComSetas || (ativacao && alvoProprio(e.target))) return;
      const avanca = [
        "ArrowDown",
        "ArrowRight",
        "PageDown",
        "Enter",
        " ",
      ].includes(e.key);
      const volta = ["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key);
      if (avanca || volta) {
        e.preventDefault();
        ir(volta || (e.key === " " && e.shiftKey) ? -1 : 1);
      }
    }
    window.addEventListener("keydown", teclar);
    return () => window.removeEventListener("keydown", teclar);
  }, [destinoSaida, ir, leitura, router, sairPara, temDialogo, transicao]);

  const rolar = (e: WheelEvent<HTMLElement>) => {
    if (
      leitura ||
      temDialogo() ||
      e.ctrlKey ||
      Math.abs(e.deltaX) > Math.abs(e.deltaY)
    )
      return;
    if (
      e.target instanceof Element &&
      e.target.closest('[data-scroll-local], [role="listbox"], details[open]')
    )
      return;
    const r = rolagem.current,
      agora = performance.now();
    if (agora - r.ultima > 200 || Math.sign(r.total) !== Math.sign(e.deltaY)) {
      r.total = 0;
      r.consumida = false;
    }
    r.ultima = agora;
    r.total +=
      e.deltaY *
      (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
    if (!r.consumida && Math.abs(r.total) >= 38) {
      r.consumida = true;
      ir(Math.sign(r.total));
    }
  };
  const pressionar = (e: PointerEvent<HTMLElement>) => {
    if (leitura || !e.isPrimary || e.button !== 0) return;
    suprimirClique.current = false;
    if (
      temDialogo() ||
      (e.target instanceof Element &&
        e.target.closest(
          '[data-capture-drag="true"], input, select, textarea, details[open]',
        ))
    )
      return;
    if (!alvoProprio(e.target)) {
      if (!parado && fundoAtivo && shader.current) {
        const m = medidaPalco.current;
        if (m.width > 0 && m.height > 0) {
          shader.current.dispararRipple(
            (e.clientX - m.left) / m.width,
            (e.clientY - m.top) / m.height,
            0.72,
          );
        }
      }
      window.clearTimeout(esperaPressao.current);
      esperaPressao.current = window.setTimeout(() => setSegurando(true), 220);
    }
    gesto.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        inicio: performance.now(),
        eixo: null,
      };
  };
  const mover = (e: PointerEvent<HTMLElement>) => {
    if (!parado && fundoAtivo && shader.current) {
      let m = medidaPalco.current;
      if (m.width <= 0 || m.height <= 0) {
        const r = e.currentTarget.getBoundingClientRect();
        m = { left: r.left, top: r.top, width: r.width, height: r.height };
        medidaPalco.current = m;
      }
      if (m.width > 0 && m.height > 0) {
        shader.current.atualizarPonteiro(
          (e.clientX - m.left) / m.width,
          (e.clientY - m.top) / m.height,
        );
      }
    }
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (!g.eixo) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.22) {
        g.eixo = "x";
      } else if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.22) {
        g.eixo = "y";
        window.clearTimeout(esperaPressao.current);
        e.currentTarget.setPointerCapture(g.id);
      }
    }
    if (g.eixo === "y" && !parado) {
      const limite =
        (indice === 0 && dy > 0) || (indice === etapas.length - 1 && dy < 0);
      arraste.set(
        Math.sign(dy) *
          (1 - Math.exp(-Math.abs(dy) / 155)) *
          (limite ? 20 : 68),
      );
    }
  };
  const soltar = (e: PointerEvent<HTMLElement>, cancelar = false) => {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    gesto.current = null;
    const dy = e.clientY - g.y;
    if (
      g.eixo === "y" ||
      Math.abs(e.clientX - g.x) > 12 ||
      Math.abs(dy) > 12 ||
      performance.now() - g.inicio > 550
    )
      suprimirClique.current = true;
    if (
      !cancelar &&
      g.eixo === "y" &&
      (Math.abs(dy) > 46 ||
        (Math.abs(dy) > 22 &&
          Math.abs(dy) / Math.max(1, performance.now() - g.inicio) > 0.35))
    )
      ir(dy < 0 ? 1 : -1);
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    animate(arraste, 0, { type: "spring", stiffness: 290, damping: 32 });
  };

  return (
    <motion.main
      ref={palco}
      tabIndex={-1}
      aria-label="Minha retrospectiva"
      data-pausado={segurando || pausaManual || leitura || undefined}
      initial={{ opacity: parado ? 1 : 0, backgroundColor: paleta.papel }}
      animate={{
        opacity: fechandoTransicao ? 0 : expandindoTransicao ? 0 : 1,
        backgroundColor: paleta.papel,
      }}
      transition={{
        opacity: { duration: parado ? 0 : fechandoTransicao ? 0.22 : 0.48, ease: CURVA },
        backgroundColor: { duration: parado ? 0 : 0.46, ease: CURVA },
      }}
      className={`${styles.palco} ${leitura ? styles.leitura : ""} outline-none`}
      style={
        {
          "--retro-texto": paleta.texto,
          "--retro-tinta": paleta.tinta,
          "--retro-papel": paleta.papel,
        } as CSSProperties
      }
      onWheel={rolar}
      onPointerDown={pressionar}
      onPointerMove={mover}
      onPointerLeave={() => {
        if (!parado && fundoAtivo && shader.current) {
          shader.current.atualizarPonteiro(0.5, 0.5);
        }
      }}
      onPointerUp={(e) => soltar(e)}
      onPointerCancel={(e) => soltar(e, true)}
      onClickCapture={(e) => {
        if (suprimirClique.current && e.detail !== 0) {
          suprimirClique.current = false;
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      <div
        aria-hidden="true"
        data-edicao={etapa}
        className={styles.fundoTinta}
      >
        <RetroShaderCanvas
          cena={cena}
          tempoDaCena={parado || (etapa === "abertura" && jaAbriu) ? undefined : relogio.tempo}
          forcarBackend={forcarBackend}
          ativo={fundoAtivo}
          onInstancia={definirShader}
          className="h-1/2 w-1/2 origin-top-left scale-200"
        />
      </div>
      <motion.div
        className="h-full"
        inert={leitura}
        aria-hidden={leitura}
        animate={{ opacity: leitura ? 0 : 1, scale: leitura && !parado ? 0.97 : 1 }}
        transition={{ duration: parado ? 0 : leitura ? 0.24 : 0.28, ease: CURVA }}
        style={{ pointerEvents: leitura ? "none" : "auto" }}
      >
          <header
            className={styles.cabecalho}
            data-formando={emRegistro}
            inert={emRegistro}
            aria-hidden={emRegistro}
            data-no-story-tap="true"
          >
            <div
              className={styles.barras}
              role="progressbar"
              aria-label="Progresso da retrospectiva"
              aria-valuemin={1}
              aria-valuemax={etapas.length}
              aria-valuenow={indice + 1}
              aria-valuetext={`${indice + 1} de ${etapas.length}: ${NOMES[etapa]}`}
            >
              {etapas.map((id, i) => (
                <span
                  key={id}
                  className={styles.barra}
                  data-lida={i < indice}
                  data-atual={i === indice || undefined}
                >
                  {i === indice && <motion.i key={id} style={{ scaleX: parado ? 1 : fracao }} />}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={null}
                size={null}
                type="button"
                className={styles.utilitario}
                onClick={() => trocarLeitura(true)}
                aria-label="Modo leitura"
              >
                <BookOpen size={18} />
              </Button>
              <Link
                href={destinoSaida}
                className={styles.utilitario}
                aria-label="Fechar"
                onClick={(e) => {
                  if (!transicao || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  transicao.fecharRetrospectiva(sairPara);
                }}
              >
                <X size={18} />
              </Link>
            </div>
          </header>
          <p role="status" className="sr-only">
            {NOMES[etapa]}. Cena {indice + 1} de {etapas.length}.
          </p>
          <nav
            aria-label="Navegação por cenas"
            className="absolute left-4 top-16 z-40 text-[var(--retro-texto)]"
          >
            {!parado && (
              <Button variant={null} size={null} className="sr-only focus-visible:not-sr-only focus-visible:bg-[var(--retro-papel)]"
                aria-pressed={pausaManual} onClick={() => setPausaManual(p => !p)}>
                {pausaManual ? "Retomar reprodução" : "Pausar reprodução"}
              </Button>
            )}
            {indice > 0 && (
              <Button
                variant={null}
                size={null}
                className="sr-only focus-visible:not-sr-only focus-visible:bg-[var(--retro-papel)]"
                onClick={() => ir(-1)}
              >
                Cena anterior
              </Button>
            )}
            {indice < etapas.length - 1 && (
              <Button
                variant={null}
                size={null}
                className="sr-only focus-visible:not-sr-only focus-visible:bg-[var(--retro-papel)]"
                onClick={avancar}
              >
                Próxima cena
              </Button>
            )}
          </nav>
          <motion.div
            style={{ y: arraste }}
            className="relative z-10 h-full w-full"
          >
            <AnimatePresence initial={false} custom={direcao}>
              <Pagina
                key={etapa}
                etapa={etapa}
                parado={parado}
                direcao={direcao}
              >
                <TempoDaCena.Provider value={relogio.tempo}>
                {etapa === "abertura" && (
                  <IntroAbertura
                    revisita={jaAbriu}
                    parado={parado}
                    nome={dados.nome}
                    comecando={dados.comecando}
                    onFaseChange={setFase}
                  />
                )}
                {etapa === "primeira_conversa" && (
                  <CenaPrimeiraConversa
                    parado={parado}
                    dados={dados}
                  />
                )}
                {etapa === "intervalo" && <CenaIntervalo parado={parado} />}
                {etapa === "assuntos" && (
                  <CenaAssuntos conversas={dados.conversas} encontros={dados.encontros} parado={parado} />
                )}
                {etapa === "perfil" && dados.conversas.persona && (
                  <CenaPerfil
                    persona={dados.conversas.persona}
                    parado={parado}
                  />
                )}
                {etapa === "encontros_horas" && (
                  <CenaEncontrosHoras
                    parado={parado}
                    dados={dados}
                  />
                )}
                {etapa === "combinados" && (
                  <CenaCombinados itens={dados.combinados} parado={parado} onContinuar={sairDaPilha} />
                )}
                {etapa === "roda" && (
                  <Preludio
                    inicio="Lembra da sua primeira" fecho="Roda da Vida?"
                    parado={parado}
                  >
                    <CenaRodaVida dados={dados} parado={parado} />
                  </Preludio>
                )}
                {etapa === "liza" && <CenaLiza atividade={dados.atividade} nome={dados.nome} comecando={dados.comecando} parado={parado} />}
                {etapa === "escolha" && (
                  <Preludio
                    inicio="Eu mostrei algumas lembranças." fecho="Agora escolha a sua."
                    parado={parado}
                  >
                    <CenaEscolhaLembranca
                      dados={dados}
                      lembrancaEscolhida={lembranca}
                      onEscolher={setLembranca}
                      parado={parado}
                    />
                  </Preludio>
                )}
                {etapa === "card" && (
                  <Preludio inicio="Tem cartaz pra guardar" fecho="ou mandar pra alguém." parado={parado}>
                    <CenaCardFinal
                      parado={parado}
                      dados={dados}
                      preferencias={preferencias}
                      onAjustar={(parcial) =>
                        setPreferencias((antes) => ({ ...antes, ...parcial }))
                      }
                      lembrancaEscolhida={lembranca}
                      onMudarLembranca={setLembranca}
                    />
                  </Preludio>
                )}
                </TempoDaCena.Provider>
              </Pagina>
            </AnimatePresence>
          </motion.div>
      </motion.div>
      <AnimatePresence>
        {leitura && (
          <motion.div
            key="modo-leitura"
            className="fixed inset-0 z-30 h-full w-full"
            initial={{ opacity: parado ? 1 : 0, y: parado ? 0 : 20 }}
            animate={{
              opacity: 1,
              y: 0,
              transition: { duration: parado ? 0 : 0.30, ease: CURVA },
            }}
            exit={{
              opacity: 0,
              y: parado ? 0 : 14,
              transition: { duration: parado ? 0 : 0.20, ease: [0.4, 0, 1, 1] },
            }}
          >
            <ModoLinear
              dados={dados}
              lembrancaEscolhida={lembranca}
              sairPara={sairPara}
              onVerCartazes={() => {
                const destino = etapas.length - 1;
                setDirecao(destino < indice ? -1 : 1);
                setIndice(destino);
                setJaAbriu(true);
                trocarLeitura(false);
              }}
              onVoltarStories={() => trocarLeitura(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.main>
  );
}
