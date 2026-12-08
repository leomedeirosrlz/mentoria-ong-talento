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
} from "motion/react";
import { BookOpen, X } from "@phosphor-icons/react";
import {
  criarCenaRetro,
  type RetroBackend,
  type RetroCenaId,
} from "@/lib/retrospectiva-shader/cena";
import type { InstanciaRetroShader } from "@/lib/retrospectiva-shader/engine";
import { ArteEdicao, TINTAS, type EtapaRetroId } from "./arte-edicao";
import { CARTAZ_INICIAL, type PreferenciasCartaz } from "./cartaz-impresso";
import { CenaCardFinal } from "./cena-card-final";
import { CenaCombinados } from "./cena-combinados";
import { CenaEncontrosHoras } from "./cena-encontros-horas";
import { CenaEscolhaLembranca } from "./cena-escolha-lembranca";
import { CenaPrimeiraConversa } from "./cena-primeira-conversa";
import { CenaRodaVida } from "./cena-roda-vida";
import type { EncontroRetroDemo, RetroDemoDados } from "./fixtures-demo";
import { IntroAbertura, type FaseAbertura } from "./intro-abertura";
import { ModoLinear } from "./modo-linear";
import { RetroShaderCanvas } from "./shader-canvas";
import styles from "./edicao.module.css";

const CURVA = [0.24, 0.78, 0.18, 1] as const;
const ALVO_PROPRIO =
  'button, a, input, select, textarea, summary, [role="button"], [role="slider"], [data-no-story-tap="true"]';
const NOMES: Record<EtapaRetroId, string> = {
  abertura: "Abertura",
  primeira_conversa: "A primeira conversa",
  encontros_horas: "Encontros e horas",
  combinados: "Os combinados",
  roda: "Roda da Vida",
  escolha: "A lembrança que fica",
  card: "Seu cartaz",
};
const MATERIAIS: Record<EtapaRetroId, RetroCenaId> = {
  abertura: "capa",
  primeira_conversa: "capa",
  encontros_horas: "panorama",
  combinados: "afinidade",
  roda: "afinidade",
  escolha: "panorama",
  card: "arte_final",
};

function alvoProprio(alvo: EventTarget | null) {
  return alvo instanceof Element && Boolean(alvo.closest(ALVO_PROPRIO));
}

function Folha({
  etapa,
  direcao,
  parado,
}: {
  etapa: EtapaRetroId;
  direcao: number;
  parado: boolean;
}) {
  const presente = useIsPresent();
  const adiante = direcao > 0;
  let inicio = adiante
    ? "polygon(0 105%, 100% 125%, 100% 125%, 0 125%)"
    : "polygon(0 -25%, 100% -25%, 100% -5%, 0 -25%)";
  let fim = "polygon(0 0%, 100% 0%, 100% 100%, 0 100%)";
  if (etapa === "roda") {
    inicio = "circle(0% at 50% 52%)";
    fim = "circle(115% at 50% 52%)";
  } else if (etapa === "escolha") {
    inicio = adiante ? "inset(0% 0% 0% 100%)" : "inset(0% 100% 0% 0%)";
    fim = "inset(0% 0% 0% 0%)";
  }
  return (
    <motion.div
      aria-hidden="true"
      className="absolute inset-0"
      style={{ backgroundColor: TINTAS[etapa].papel, zIndex: presente ? 1 : 0 }}
      initial={{ clipPath: parado ? fim : inicio }}
      animate={{ clipPath: fim }}
      exit={{ opacity: [1, 1] }}
      transition={{ duration: parado ? 0 : 0.5, ease: [0.46, 0, 0.16, 1] }}
    />
  );
}

function Pagina({
  children,
  etapa,
  direcao,
  parado,
}: {
  children: ReactNode;
  etapa: EtapaRetroId;
  direcao: number;
  parado: boolean;
}) {
  const presente = useIsPresent();
  // A chapa de fundo continua no lugar. Só o texto passa por sua máscara.
  return (
    <motion.div
      data-story={etapa}
      inert={!presente}
      aria-hidden={!presente}
      custom={direcao}
      className="absolute inset-0"
      style={{
        color: TINTAS[etapa].texto,
        pointerEvents: presente ? "auto" : "none",
      }}
      variants={{
        entrada: (sentido: number) => ({
          opacity: 0,
          y: parado ? 0 : sentido * 24,
        }),
        leitura: {
          opacity: 1,
          y: 0,
          transition: {
            duration: parado ? 0 : 0.4,
            delay: parado ? 0 : 0.16,
            ease: CURVA,
          },
        },
        saida: (sentido: number) => ({
          opacity: 0,
          y: parado ? 0 : sentido * -18,
          transition: {
            duration: parado ? 0 : 0.16,
            ease: [0.5, 0, 0.85, 0.6],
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
}: {
  dados: RetroDemoDados;
  forcarBackend?: RetroBackend | "auto";
}) {
  const router = useRouter();
  const palco = useRef<HTMLElement>(null);
  const camadaTinta = useRef<HTMLDivElement>(null);
  const motor = useRef<InstanciaRetroShader | null>(null);
  const gesto = useRef<Gesto | null>(null);
  const suprimirClique = useRef(false);
  const rolagem = useRef({ ultima: -Infinity, total: 0, consumida: false });
  const ultimaTroca = useRef(-Infinity);
  const [indice, setIndice] = useState(0);
  const [direcao, setDirecao] = useState(1);
  const [fase, setFase] = useState<FaseAbertura>("formando");
  const [leitura, setLeitura] = useState(false);
  const [lembranca, setLembranca] = useState<EncontroRetroDemo | null>(null);
  const [preferencias, setPreferencias] =
    useState<PreferenciasCartaz>(CARTAZ_INICIAL);
  const [guardados, setGuardados] = useState<string[]>([]);
  const parado = useMovimentoReduzido() || forcarBackend === "poster";
  const arraste = useMotionValue(0);
  const desvio = useMotionValue(0);
  const pressao = useMotionValue(0);

  const etapas = useMemo<EtapaRetroId[]>(() => {
    if (dados.comecando) return ["abertura", "primeira_conversa", "card"];
    const roteiro: EtapaRetroId[] = [
      "abertura",
      "primeira_conversa",
      "encontros_horas",
    ];
    if (dados.combinados.length) roteiro.push("combinados");
    if (dados.roda?.areas.length) roteiro.push("roda");
    if (dados.encontros.length > 1) roteiro.push("escolha");
    return [...roteiro, "card"];
  }, [dados]);
  const etapa = etapas[indice];
  const paleta = TINTAS[etapa];
  const material = MATERIAIS[etapa];
  const cena = useMemo(
    () =>
      criarCenaRetro({
        id: material,
        seed: dados.seed,
        comecando: dados.comecando,
      }),
    [material, dados.seed, dados.comecando],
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
      desvio.set((nx - 0.5) * 19 * forca);
      pressao.set((ny - 0.5) * 20 * forca);
      animate(desvio, 0, { type: "spring", stiffness: 145, damping: 18 });
      animate(pressao, 0, { type: "spring", stiffness: 145, damping: 18 });
    },
    [apontar, desvio, pressao, parado],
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
      setDirecao(Math.sign(delta));
      if (etapas[proximo] === "abertura") setFase("formando");
      setIndice(proximo);
      palco.current?.focus({ preventScroll: true });
    },
    [etapas, indice, parado],
  );

  const avancar = () => ir(1);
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
        else router.push("/demo");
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
  }, [ir, leitura, emRegistro, router, temDialogo]);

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
      pressao.set(arraste.get() * 0.46);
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
    animate(pressao, 0, { type: "spring", stiffness: 250, damping: 30 });
    motor.current?.atualizarDeslocamento(0);
  };

  return (
    <motion.main
      ref={palco}
      tabIndex={-1}
      aria-label="Minha retrospectiva"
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
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 isolate overflow-hidden"
      >
        <AnimatePresence initial={false}>
          <Folha key={etapa} etapa={etapa} direcao={direcao} parado={parado} />
        </AnimatePresence>
      </div>
      <div
        ref={camadaTinta}
        aria-hidden="true"
        data-edicao={etapa}
        className={styles.fundoTinta}
      >
        <RetroShaderCanvas
          cena={cena}
          forcarBackend={forcarBackend}
          ativo={!leitura}
          onInstancia={ligarMotor}
          className="h-1/2 w-1/2 origin-top-left scale-200"
        />
      </div>
      {!leitura && (
        <>
          <ArteEdicao
            etapa={etapa}
            emRegistro={emRegistro}
            parado={parado}
            desvio={desvio}
            pressao={pressao}
          />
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
                  data-lida={i <= indice}
                />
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
                href="/demo"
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
            <AnimatePresence custom={direcao} initial={false}>
              <Pagina
                key={etapa}
                etapa={etapa}
                direcao={direcao}
                parado={parado}
              >
                {etapa === "abertura" && (
                  <IntroAbertura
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
                    dados={dados}
                    onAvancar={avancar}
                    onRipple={toque}
                  />
                )}
                {etapa === "encontros_horas" && (
                  <CenaEncontrosHoras dados={dados} onRipple={toque} />
                )}
                {etapa === "combinados" && (
                  <CenaCombinados
                    dados={dados}
                    guardadosPrivados={guardados}
                    onRipple={toque}
                    onToggleGuardarPrivado={(id) =>
                      setGuardados((prev) =>
                        prev.includes(id)
                          ? prev.filter((item) => item !== id)
                          : [...prev, id],
                      )
                    }
                  />
                )}
                {etapa === "roda" && (
                  <CenaRodaVida dados={dados} onRipple={toque} />
                )}
                {etapa === "escolha" && (
                  <CenaEscolhaLembranca
                    dados={dados}
                    lembrancaEscolhida={lembranca}
                    onEscolher={setLembranca}
                    onAvancarParaCard={avancar}
                    onRipple={toque}
                  />
                )}
                {etapa === "card" && (
                  <CenaCardFinal
                    dados={dados}
                    preferencias={preferencias}
                    onAjustar={(parcial) =>
                      setPreferencias((antes) => ({ ...antes, ...parcial }))
                    }
                    lembrancaEscolhida={lembranca}
                    onMudarLembranca={setLembranca}
                    onRipple={toque}
                  />
                )}
              </Pagina>
            </AnimatePresence>
          </motion.div>
        </>
      )}
      {leitura && (
        <div className="mx-auto h-full max-w-2xl">
          <ModoLinear
            dados={dados}
            lembrancaEscolhida={lembranca}
            onVoltarStories={() => trocarLeitura(false)}
          />
        </div>
      )}
    </motion.main>
  );
}
