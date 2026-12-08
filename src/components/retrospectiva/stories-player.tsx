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
};
function alvoProprio(alvo: EventTarget | null) {
  return alvo instanceof Element && Boolean(alvo.closest(ALVO_PROPRIO));
}

function Pagina({
  children,
  etapa,
  parado,
}: {
  children: ReactNode;
  etapa: EtapaRetroId;
  parado: boolean;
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
      variants={{
        entrada: { opacity: parado ? 1 : 0 },
        leitura: { opacity: 1, transition: { duration: parado ? 0 : 0.34, delay: parado ? 0 : 0.24 } },
        saida: { opacity: 0, transition: { duration: parado ? 0 : 0.20 } },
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
  const palco = useRef<HTMLElement>(null);
  const camadaTinta = useRef<HTMLDivElement>(null);
  const motor = useRef<InstanciaRetroShader | null>(null);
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
  const [explorando, setExplorando] = useState(false);
  const [pausaManual, setPausaManual] = useState(false);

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
  const [jaAbriu, setJaAbriu] = useState(indice > 0);
  const etapa = etapas[indice];
  const relogio = useMemo(() => ({ etapa, tempo: motionValue(0) }), [etapa]);
  const { duracao, aguardaGesto } = ritmoDaCena(
    etapa,
    marcosDoTempo(medidaDeTempo(dados.minutosEmDupla)?.horas ?? 0).length,
    dados.combinados.some(c => c.status === "feito") &&
      dados.combinados.some(c => c.status === "em_aberto"),
    Boolean(dados.atividade.liza && dados.atividade.destaque),
  );
  const fracao = useTransform(relogio.tempo, [0, duracao], [0, 1]);
  const paleta = TINTAS[etapa];
  const cena = useMemo(
    () => vidroDaEtapa(etapa, dados.seed, dados.comecando),
    [etapa, dados.seed, dados.comecando],
  );
  const emRegistro = etapa === "abertura" && fase !== "convite";
  const ligarMotor = useCallback((instancia: InstanciaRetroShader | null) => {
    motor.current = instancia;
  }, []);

  const apontar = useCallback((x: number, y: number) => {
    const nx = Math.max(0, Math.min(1, x));
    const ny = Math.max(0, Math.min(1, y));
    motor.current?.atualizarPonteiro(nx, ny);
    const camada = camadaTinta.current;
    if (camada?.firstElementChild?.hasAttribute("data-retro-papel-movel")) {
      camada.style.setProperty("--retro-tinta-x", `${(nx - 0.5) * 5}%`);
      camada.style.setProperty("--retro-tinta-y", `${(ny - 0.5) * 5}%`);
    }
  }, []);

  const toque = useCallback(
    (x: number, y: number, forca = 0.65) => {
      if (parado || !palco.current) return;
      const r = palco.current.getBoundingClientRect();
      const emPixels = x > 1 || y > 1;
      const nx = emPixels ? (x - r.left) / r.width : x;
      const ny = emPixels ? (y - r.top) / r.height : y;
      apontar(nx, ny);
      motor.current?.dispararRipple(nx, ny, forca);
    },
    [apontar, parado],
  );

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
      if (etapas[indice] === "abertura") setJaAbriu(true);
      if (etapas[proximo] === "abertura") setFase("convite");
      setExplorando(false);
      setIndice(proximo);
      palco.current?.focus({ preventScroll: true });
    },
    [etapas, indice, parado],
  );

  const avancar = useCallback(() => ir(1), [ir]);
  const concluirCena = useCallback(() => { if (!aguardaGesto && !explorando) ir(1); }, [ir, aguardaGesto, explorando]);
  useReproduzirCena(relogio.tempo, duracao, parado || leitura || segurando || pausaManual, concluirCena);

  useEffect(() => {
    const soltarPausa = () => setSegurando(false);
    window.addEventListener("pointerup", soltarPausa);
    window.addEventListener("pointercancel", soltarPausa);
    window.addEventListener("blur", soltarPausa);
    return () => {
      window.removeEventListener("pointerup", soltarPausa);
      window.removeEventListener("pointercancel", soltarPausa);
      window.removeEventListener("blur", soltarPausa);
    };
  }, []);
  const temDialogo = useCallback(
    () =>
      Boolean(
        palco.current?.querySelector(
          'dialog[open], [aria-modal="true"]:not([inert]), [data-ajuste-aberto="true"]',
        ),
      ),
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
        if (leitura) trocarLeitura(false);
        else router.push(sairPara);
        return;
      }
      if (leitura || emRegistro) return;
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
  }, [ir, leitura, emRegistro, router, sairPara, temDialogo]);

  const rolar = (e: WheelEvent<HTMLElement>) => {
    if (
      leitura ||
      emRegistro ||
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
    setSegurando(true);
    if (
      temDialogo() ||
      (e.target instanceof Element &&
        e.target.closest(
          '[data-capture-drag="true"], input, select, textarea, details[open]',
        ))
    )
      return;
    if (!alvoProprio(e.target)) toque(e.clientX, e.clientY);
    if (!emRegistro)
      gesto.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        inicio: performance.now(),
        eixo: null,
      };
  };
  const mover = (e: PointerEvent<HTMLElement>) => {
    if (!leitura && !parado && e.isPrimary) {
      const r = e.currentTarget.getBoundingClientRect();
      apontar((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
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
      motor.current?.atualizarDeslocamento(arraste.get() / 100);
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
    motor.current?.atualizarDeslocamento(0);
  };

  return (
    <motion.main
      ref={palco}
      tabIndex={-1}
      aria-label="Minha retrospectiva"
      data-pausado={segurando || pausaManual || leitura || undefined}
      initial={false}
      animate={{ backgroundColor: paleta.papel }}
      transition={{ duration: parado ? 0 : 0.46, ease: CURVA }}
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
        if (!gesto.current) apontar(0.5, 0.5);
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
      onClick={(e) => {
        if (
          leitura ||
          emRegistro ||
          alvoProprio(e.target) ||
          temDialogo() ||
          e.defaultPrevented
        )
          return;
        const r = e.currentTarget.getBoundingClientRect();
        if (etapa === "card" && e.clientX - r.left >= r.width * 0.25) return;
        ir(indice > 0 && e.clientX - r.left < r.width * 0.25 ? -1 : 1);
      }}
    >
      <div
        ref={camadaTinta}
        aria-hidden="true"
        data-edicao={etapa}
        className={styles.fundoTinta}
      >
        <RetroShaderCanvas
          cena={cena}
          forcarBackend={forcarBackend}
          ativo={!leitura && !segurando && !pausaManual}
          onInstancia={ligarMotor}
          className="h-1/2 w-1/2 origin-top-left scale-200"
        />
      </div>
      <div className="h-full" hidden={leitura} inert={leitura}>
          <header
            className={styles.cabecalho}
            data-formando={emRegistro}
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
            <div className="flex items-center">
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
                href={sairPara}
                className={styles.utilitario}
                aria-label="Fechar"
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
            {indice < etapas.length - 1 && !emRegistro && (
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
            <AnimatePresence initial={false}>
              <Pagina
                key={etapa}
                etapa={etapa}
                parado={parado}
              >
                <TempoDaCena.Provider value={relogio.tempo}>
                {etapa === "abertura" && (
                  <IntroAbertura
                    revisita={jaAbriu}
                    parado={parado}
                    nome={dados.nome}
                    comecando={dados.comecando}
                    mesInicio={
                      dados.encontros[0]?.dataCurta.match(
                        /^\d{1,2} de (.+)$/i,
                      )?.[1]
                    }
                    onFaseChange={setFase}
                    onComecar={avancar}
                    onRipple={toque}
                  />
                )}
                {etapa === "primeira_conversa" && (
                  <CenaPrimeiraConversa
                    parado={parado}
                    dados={dados}
                    onAvancar={avancar}
                    onRipple={toque}
                  />
                )}
                {etapa === "intervalo" && <CenaIntervalo parado={parado} />}
                {etapa === "assuntos" && (
                  <CenaAssuntos conversas={dados.conversas} parado={parado} />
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
                    onRipple={toque}
                  />
                )}
                {etapa === "combinados" && (
                  <CenaCombinados itens={dados.combinados} parado={parado} onExplorar={() => setExplorando(true)} />
                )}
                {etapa === "roda" && (
                  <Preludio
                    inicio="Entre uma roda e outra," fecho="o tempo passou."
                    parado={parado}
                  >
                    <CenaRodaVida dados={dados} onRipple={toque} />
                  </Preludio>
                )}
                {etapa === "liza" && <CenaLiza atividade={dados.atividade} parado={parado} />}
                {etapa === "escolha" && (
                  <Preludio
                    inicio="Uma dessas conversas" fecho="vai com você."
                    parado={parado}
                  >
                    <CenaEscolhaLembranca
                      dados={dados}
                      lembrancaEscolhida={lembranca}
                      onEscolher={setLembranca}
                      onAvancarParaCard={avancar}
                      onRipple={toque}
                    />
                  </Preludio>
                )}
                {etapa === "card" && (
                  <Preludio inicio="Essa história" fecho="agora é sua." parado={parado}>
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
      </div>
      {leitura && (
        <div className="mx-auto h-full max-w-2xl">
          <ModoLinear
            dados={dados}
            lembrancaEscolhida={lembranca}
            sairPara={sairPara}
            onVerCartazes={() => { setIndice(etapas.length - 1); setJaAbriu(true); trocarLeitura(false); }}
            onVoltarStories={() => trocarLeitura(false)}
          />
        </div>
      )}
    </motion.main>
  );
}
