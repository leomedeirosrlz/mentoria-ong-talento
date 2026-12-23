"use client";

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
import { ABERTURA } from "@/lib/retrospectiva-shader/formacao";
import { historiasPessoais } from "@/lib/retrospectiva-individual";
import { useRouter } from "next/navigation";
import {
  animate,
  AnimatePresence,
  motion,
  motionValue,
  useIsPresent,
  useMotionValue,
  useTransform,
} from "motion/react";
import { BookOpen, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { RetroBackend } from "@/lib/retrospectiva-shader/cena";
import type { InstanciaRetroShader } from "@/lib/retrospectiva-shader/engine";
import type { CenaSpec } from "@/lib/retrospectiva-edicao-cenas";
import {
  agruparCenasEmTelas,
  duracaoDaTelaAgregada,
  perguntaDaTela,
  SAUDACAO_ABERTURA_MS,
  saudacaoDaAbertura,
  tempoDaPergunta,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import {
  paletaDaEtapaAgregada,
  vidroDoCapitulo,
  type RegistroTinta,
} from "./arte-edicao";
import { CenaCardFinalAgregado } from "./cena-card-final-agregado";
import {
  CenaCapaCapitulo,
  CenaCombinadosAgregado,
  CenaCompetencias,
  CenaConectorLiza,
  CenaFechoCapitulo,
  CenaPlanoMetas,
  CenaRegistrosEditorial,
  CenaRodaAgregada,
} from "./cenas-agregadas";
import { CenaSentimentosTemas } from "./cena-sentimentos";
import { Preludio } from "./cenas-conversas";
import { CenaNumerosTrilha, CenaTempoJuntos } from "./cena-encontros";
import { CenaHorasAgregada } from "./cena-horas-agregada";
import {
  CenaAssuntosAgregada,
  CenaPersonaAgregada,
} from "./cena-assuntos-agregada";
import { IntroAbertura, type FaseAbertura } from "./intro-abertura";
import { ModoLinearAgregado } from "./modo-linear-agregado";
import { useReproduzirCena } from "./relogio-da-edicao";
import { RetroShaderCanvas } from "./shader-canvas";
import { useTransicaoRetrospectiva } from "./transicao-retrospectiva";
import { TempoDaCena } from "./use-batida";
import { useMovimentoReduzido } from "./use-movimento-reduzido";
import { useRitmoDesktop } from "./use-ritmo-desktop";
import styles from "./edicao.module.css";

const CURVA = [0.24, 0.78, 0.18, 1] as const;
const ALVO_PROPRIO =
  'button, a, input, select, textarea, summary, [role="button"], [role="slider"], [data-no-story-tap="true"]';

function alvoProprio(alvo: EventTarget | null) {
  return alvo instanceof Element && Boolean(alvo.closest(ALVO_PROPRIO));
}

/** Lista com rolagem própria que ainda anda no sentido do gesto. Só nesse
 *  caso o gesto é da lista; na borda (ou sem transbordar) ele volta ao story. */
function listaRolavel(alvo: EventTarget | null): Element | null {
  if (!(alvo instanceof Element)) return null;
  const lista = alvo.closest("[data-scroll-local]");
  return lista && lista.scrollHeight > lista.clientHeight + 1 ? lista : null;
}

function rolaNoSentido(lista: Element | null, sentido: number) {
  if (!lista || !sentido) return false;
  return sentido > 0
    ? lista.scrollTop + lista.clientHeight < lista.scrollHeight - 1
    : lista.scrollTop > 0;
}

function PaginaAgregada({
  children,
  tela,
  paleta,
  parado,
  direcao,
}: {
  children: ReactNode;
  tela: TelaAgregada;
  paleta: RegistroTinta;
  parado: boolean;
  direcao: 1 | -1;
}) {
  const presente = useIsPresent();
  return (
    <motion.div
      data-story={tela.etapa}
      data-tela-tipo={tela.tipo}
      data-sem-movimento={parado || undefined}
      data-capitulo={tela.indiceCapitulo ?? undefined}
      inert={!presente}
      aria-hidden={!presente}
      className="absolute inset-0"
      style={
        {
          "--retro-tinta": paleta.tinta,
          "--retro-texto": paleta.texto,
          color: paleta.texto,
          pointerEvents: presente ? "auto" : "none",
        } as CSSProperties
      }
      custom={direcao}
      variants={{
        entrada: (dir: number = 1) => ({
          opacity: parado ? 1 : 0,
          y: parado ? 0 : dir * (tela.tipo === "capa_capitulo" ? 22 : 12),
        }),
        leitura: {
          opacity: 1,
          y: 0,
          transition: {
            // O fundo continua em movimento durante a passagem de uma fala à outra.
            // A nova linha entra quando a anterior já saiu do campo de leitura.
            opacity: {
              delay: parado ? 0 : 0.16,
              duration: parado ? 0 : 0.27,
              ease: CURVA,
            },
            y: {
              delay: parado ? 0 : 0.14,
              duration: parado ? 0 : 0.45,
              ease: CURVA,
            },
          },
        },
        saida: (dir: number = 1) => ({
          opacity: 0,
          y: parado ? 0 : dir * -12,
          transition: {
            duration: parado ? 0 : 0.17,
            ease: [0.45, 0, 0.7, 1],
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
  toque: boolean;
  abriuNaPergunta: boolean;
  /** Lista rolável sob o dedo quando o gesto começou (tema aberto, por exemplo). */
  lista: Element | null;
  /** O gesto começou sobre controle/lista/tema aberto e não troca de edição. */
  bloqueiaLateral: boolean;
}

export function StoriesPlayerAgregado({
  cenas,
  forcarBackend = "auto",
  sairPara = "/jovem/materiais#retrospectiva",
  telaInicial,
  seed = "realiza-agregada",
  ocultarFechar = false,
  embutido = false,
  onFechar,
  onNavegarLateral,
  className,
}: {
  cenas: CenaSpec[];
  forcarBackend?: RetroBackend | "auto";
  sairPara?: string;
  telaInicial?: string;
  seed?: string;
  ocultarFechar?: boolean;
  /** Embutido numa tela maior (ex. fila de revisão): desliga atalhos globais de teclado. */
  embutido?: boolean;
  /** Callback explícito de saída (usado pelo modo imersivo da fila de revisão). */
  onFechar?: () => void;
  /** Navegação lateral externa (modo imersivo): swipe horizontal troca de
   *  edição em vez de cena. Sem a prop, o swipe horizontal segue o player. */
  onNavegarLateral?: (direcao: 1 | -1) => void;
  className?: string;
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

  const telas = useMemo(
    () => historiasPessoais(agruparCenasEmTelas(cenas)),
    [cenas],
  );

  const indiceInicial = useMemo(() => {
    if (!telaInicial || !telas.length) return 0;
    const porId = telas.findIndex(
      (t) =>
        t.id === telaInicial ||
        t.tipo === telaInicial ||
        t.etapa === telaInicial,
    );
    return Math.max(0, porId);
  }, [telaInicial, telas]);

  const [indiceBruto, setIndice] = useState(indiceInicial);
  const indice = telas.length ? Math.min(indiceBruto, telas.length - 1) : 0;
  const [direcao, setDirecao] = useState<1 | -1>(1);
  const [jaAbriu, setJaAbriu] = useState(indiceInicial > 0);
  const [fase, setFase] = useState<FaseAbertura>(
    indiceInicial > 0 ? "convite" : "formando",
  );
  const [leitura, setLeitura] = useState(false);
  const [segurando, setSegurando] = useState(false);
  const [pausaManual, setPausaManual] = useState(false);

  const parado = useMovimentoReduzido() || forcarBackend === "poster";
  const ritmoDesktop = useRitmoDesktop();
  const arraste = useMotionValue(0);
  const fundoAtivo =
    !leitura && !segurando && !pausaManual && !expandindoTransicao;

  useEffect(() => {
    sinalizarPalcoPronto?.();
  }, [sinalizarPalcoPronto]);

  const definirShader = useCallback(
    (instancia: InstanciaRetroShader | null) => {
      shader.current = instancia;
    },
    [],
  );

  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    const atualizarMedida = () => {
      const r = el.getBoundingClientRect();
      medidaPalco.current = {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    };
    atualizarMedida();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(atualizarMedida);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const dispararRipplePalco = useCallback(
    (clientX: number, clientY: number, forca = 0.85) => {
      if (parado || !fundoAtivo || !shader.current) return;
      let m = medidaPalco.current;
      if ((m.width <= 0 || m.height <= 0) && palco.current) {
        const r = palco.current.getBoundingClientRect();
        m = { left: r.left, top: r.top, width: r.width, height: r.height };
        medidaPalco.current = m;
      }
      if (m.width > 0 && m.height > 0) {
        shader.current.dispararRipple(
          (clientX - m.left) / m.width,
          (clientY - m.top) / m.height,
          forca,
        );
      }
    },
    [fundoAtivo, parado],
  );

  const tela = telas[indice];
  const relogio = useMemo(
    () => ({ id: tela?.id ?? "vazio", tempo: motionValue(0) }),
    [tela?.id],
  );
  const duracao = useMemo(
    () => (tela ? duracaoDaTelaAgregada(tela, ritmoDesktop) : 4000),
    [ritmoDesktop, tela],
  );
  const [inicio, fecho] = tela ? perguntaDaTela(tela) : ["", ""];
  const espera = tela ? tempoDaPergunta(tela, ritmoDesktop) : 0;
  const fracao = useTransform(relogio.tempo, [0, duracao], [0, 1]);

  const paleta = useMemo(
    () =>
      paletaDaEtapaAgregada({
        etapa: tela?.etapa ?? "abertura",
        trilha: tela?.trilha ?? "dpp",
        papelLeitor: tela?.papel ?? "jovem",
      }),
    [tela?.etapa, tela?.papel, tela?.trilha],
  );

  const cenaShader = useMemo(
    () =>
      vidroDoCapitulo({
        etapa: tela?.etapa ?? "abertura",
        seed,
        trilha: tela?.trilha ?? "dpp",
        papel: tela?.papel ?? "jovem",
        indiceCapitulo: tela?.indiceCapitulo ?? 0,
        ordemNarrativa: indice,
        comecando: tela?.tipo === "abertura" ? tela.comecando : false,
      }),
    [indice, seed, tela],
  );

  const emRegistro = tela?.tipo === "abertura" && fase !== "convite";

  // Na abertura, a "resposta" é o convite: avançar durante a formação da
  // marca entrega o convite em vez de pular a abertura inteira. Só quem já
  // passou por ela (revisita) segue direto.
  const horaDaResposta =
    tela?.tipo === "abertura"
      ? jaAbriu
        ? 0
        : ABERTURA.revelar + SAUDACAO_ABERTURA_MS + espera
      : espera;
  const ir = useCallback(
    (delta: number) => {
      if (!telas.length) return;
      // Avançar no suspense entrega a resposta em vez de pular o fato.
      if (
        delta > 0 &&
        !parado &&
        relogio.tempo.get() < horaDaResposta &&
        !pausaManual
      ) {
        relogio.tempo.set(horaDaResposta + 1);
        ultimaTroca.current = performance.now();
        return;
      }
      const proximo = Math.max(0, Math.min(telas.length - 1, indice + delta));
      const agora = performance.now();
      if (
        proximo === indice ||
        agora - ultimaTroca.current < (parado ? 100 : 370)
      ) {
        return;
      }
      ultimaTroca.current = agora;
      setSegurando(false);
      setDirecao(delta < 0 ? -1 : 1);
      if (telas[indice]?.tipo === "abertura") setJaAbriu(true);
      if (telas[proximo]?.tipo === "abertura") setFase("convite");
      setIndice(proximo);
      palco.current?.focus({ preventScroll: true });
    },
    [indice, parado, telas, relogio, horaDaResposta, pausaManual],
  );

  const avancar = useCallback(() => ir(1), [ir]);

  const sairDaPilha = useCallback(() => {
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
          'dialog[open], [aria-modal="true"]:not([inert]), [data-ajuste-aberto="true"]',
        ) ?? [],
      ).some((el) => !el.closest("[hidden], [inert]")),
    [],
  );

  // O tema aberto não é diálogo: o story segue andando por toque, seta e
  // deslize. Só o Escape é dele, pra fechar o tema em vez da retrospectiva.
  const temTemaAberto = useCallback(
    () =>
      Array.from(
        palco.current?.querySelectorAll('[data-tema-aberto="true"]') ?? [],
      ).some((el) => !el.closest("[hidden], [inert]")),
    [],
  );

  const trocarLeitura = useCallback((valor: boolean) => {
    setLeitura(valor);
    requestAnimationFrame(() => {
      if (valor) {
        palco.current
          ?.querySelector<HTMLButtonElement>('[role="region"] button')
          ?.focus({ preventScroll: true });
      } else {
        palco.current
          ?.querySelector<HTMLButtonElement>('[aria-label="Modo leitura"]')
          ?.focus({ preventScroll: true });
      }
    });
  }, []);

  useEffect(() => {
    if (embutido) return;
    function teclar(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        temDialogo()
      ) {
        return;
      }
      if (e.key === "Escape") {
        if (temTemaAberto()) return;
        e.preventDefault();
        if (leitura) trocarLeitura(false);
        else if (onFechar) onFechar();
        else if (transicao) transicao.fecharRetrospectiva(sairPara);
        else router.push(destinoSaida);
        return;
      }
      if (leitura) return;
      if (e.shiftKey && e.key !== " ") return;
      const controleComSetas =
        e.target instanceof Element &&
        e.target.closest(
          'input, select, textarea, [contenteditable="true"], [role="slider"], [role="tab"]',
        );
      const ativacao = e.key === "Enter" || e.key === " ";
      if (controleComSetas || (ativacao && alvoProprio(e.target))) return;
      const sentidoDaSeta =
        e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (rolaNoSentido(listaRolavel(e.target), sentidoDaSeta)) return;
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
  }, [
    destinoSaida,
    embutido,
    ir,
    leitura,
    onFechar,
    router,
    sairPara,
    temDialogo,
    temTemaAberto,
    transicao,
    trocarLeitura,
  ]);

  const rolar = (e: WheelEvent<HTMLElement>) => {
    if (
      leitura ||
      temDialogo() ||
      e.ctrlKey ||
      Math.abs(e.deltaX) > Math.abs(e.deltaY)
    ) {
      return;
    }
    if (
      e.target instanceof Element &&
      e.target.closest('[role="listbox"], details[open]')
    ) {
      return;
    }
    if (rolaNoSentido(listaRolavel(e.target), Math.sign(e.deltaY))) return;
    const r = rolagem.current;
    const agora = performance.now();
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
    ) {
      return;
    }
    const lista = listaRolavel(e.target);
    const livre = !alvoProprio(e.target);
    const bloqueiaLateral = Boolean(
      lista ||
        temTemaAberto() ||
        (e.target instanceof Element &&
          e.target.closest(
            '[role="slider"], [data-no-story-tap="true"], [data-gesto-horizontal], button, a, input, select, textarea, summary, [role="button"], details[open]',
          )),
    );
    if (livre) {
      // No modo imersivo o ripple só nasce no toque confirmado; swipe
      // horizontal/vertical não pode parecer um toque acidental na cena.
      if (!onNavegarLateral) dispararRipplePalco(e.clientX, e.clientY, 0.72);
      window.clearTimeout(esperaPressao.current);
      esperaPressao.current = window.setTimeout(() => setSegurando(true), 220);
    }
    gesto.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      inicio: performance.now(),
      eixo: null,
      toque: livre && !emRegistro && !expandindoTransicao,
      abriuNaPergunta: !parado && relogio.tempo.get() < horaDaResposta,
      lista,
      bloqueiaLateral,
    };
  };

  const mover = (e: PointerEvent<HTMLElement>) => {
    if (
      e.pointerType === "mouse" &&
      !e.buttons &&
      !parado &&
      fundoAtivo &&
      shader.current
    ) {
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
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.eixo) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.22) {
        g.eixo = "x";
      } else if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.22) {
        g.eixo = "y";
        window.clearTimeout(esperaPressao.current);
        e.currentTarget.setPointerCapture(g.id);
      }
    }
    if (g.eixo === "y" && !parado && !rolaNoSentido(g.lista, -Math.sign(dy))) {
      const limite =
        (indice === 0 && dy > 0) || (indice === telas.length - 1 && dy < 0);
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
    const dx = e.clientX - g.x;
    if (
      g.eixo === "y" ||
      Math.abs(e.clientX - g.x) > 12 ||
      Math.abs(dy) > 12 ||
      performance.now() - g.inicio > 550
    ) {
      suprimirClique.current = true;
    }
    const rapido = (d: number) =>
      Math.abs(d) > 46 ||
      (Math.abs(d) > 22 &&
        Math.abs(d) / Math.max(1, performance.now() - g.inicio) > 0.35);
    // Deslizar pra cima (ou pra esquerda, como nos stories) avança. Em cima
    // de uma lista que ainda rola naquele sentido, o deslize é da lista.
    if (
      !cancelar &&
      g.eixo === "y" &&
      rapido(dy) &&
      !rolaNoSentido(g.lista, -Math.sign(dy))
    ) {
      ir(dy < 0 ? 1 : -1);
    }
    if (
      !cancelar &&
      g.eixo === "x" &&
      rapido(dx) &&
      !(
        e.target instanceof Element &&
        e.target.closest(
          '[role="slider"], [data-no-story-tap="true"], [data-gesto-horizontal]',
        )
      )
    ) {
      if (onNavegarLateral) {
        if (!g.bloqueiaLateral) onNavegarLateral(dx < 0 ? 1 : -1);
      } else {
        ir(dx < 0 ? 1 : -1);
      }
    }
    // O toque pertence à cena em que começou. Segurar pausa, arrastar
    // navega e um toque que atravessa a revelação não pula a resposta.
    if (
      !cancelar &&
      !leitura &&
      !temDialogo() &&
      g.toque &&
      !g.eixo &&
      !alvoProprio(e.target) &&
      !suprimirClique.current &&
      performance.now() - g.inicio < 220
    ) {
      const { left, width } = e.currentTarget.getBoundingClientRect();
      const voltar = g.x < left + width / 2;
      if (
        voltar ||
        !g.abriuNaPergunta ||
        relogio.tempo.get() < horaDaResposta
      ) {
        if (onNavegarLateral) dispararRipplePalco(g.x, g.y, 0.72);
        ir(voltar ? -1 : 1);
      }
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    animate(arraste, 0, { type: "spring", stiffness: 290, damping: 32 });
  };

  if (!tela) {
    return (
      <ModoLinearAgregado
        cenas={cenas}
        sairPara={sairPara}
        ocultarFechar={ocultarFechar}
      />
    );
  }

  return (
    <motion.main
      ref={palco}
      tabIndex={-1}
      aria-label="Minha retrospectiva"
      data-pausado={segurando || pausaManual || leitura || undefined}
      data-leitura={leitura ? "true" : undefined}
      data-modo-retro="agregada"
      data-papel-retro={tela.papel}
      initial={{ opacity: parado ? 1 : 0, backgroundColor: paleta.papel }}
      animate={{
        opacity: fechandoTransicao ? 0 : expandindoTransicao ? 0 : 1,
        backgroundColor: paleta.papel,
      }}
      transition={{
        opacity: {
          duration: parado ? 0 : fechandoTransicao ? 0.22 : 0.48,
          ease: CURVA,
        },
        backgroundColor: { duration: parado ? 0 : 0.46, ease: CURVA },
      }}
      className={`${styles.palco} ${leitura ? styles.leitura : ""} outline-none ${className ?? ""}`}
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
        data-edicao={tela.etapa}
        className={styles.fundoTinta}
      >
        <RetroShaderCanvas
          cena={cenaShader}
          tempoDaCena={
            parado || (tela.tipo === "abertura" && jaAbriu)
              ? undefined
              : relogio.tempo
          }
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
        animate={{
          opacity: leitura ? 0 : 1,
          scale: leitura && !parado ? 0.97 : 1,
        }}
        transition={{
          duration: parado ? 0 : leitura ? 0.24 : 0.28,
          ease: CURVA,
        }}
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
            aria-valuemax={telas.length}
            aria-valuenow={indice + 1}
            aria-valuetext={`${indice + 1} de ${telas.length}: ${tela.tituloAcessivel}`}
          >
            {telas.map((item, i) => {
              return (
                <span
                  key={item.id}
                  className={styles.barra}
                  data-lida={i < indice}
                  data-atual={i === indice || undefined}
                >
                  {i === indice && (
                    <motion.i
                      key={item.id}
                      style={{ scaleX: parado ? 1 : fracao }}
                    />
                  )}
                </span>
              );
            })}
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
            {!ocultarFechar &&
              (onFechar ? (
                <Button
                  variant={null}
                  size={null}
                  type="button"
                  className={styles.utilitario}
                  onClick={onFechar}
                  aria-label="Fechar"
                >
                  <X size={18} />
                </Button>
              ) : (
                <Link
                  href={destinoSaida}
                  className={styles.utilitario}
                  aria-label="Fechar"
                  onClick={(e) => {
                    if (
                      !transicao ||
                      e.metaKey ||
                      e.ctrlKey ||
                      e.shiftKey ||
                      e.altKey ||
                      e.button !== 0
                    ) {
                      return;
                    }
                    e.preventDefault();
                    transicao.fecharRetrospectiva(sairPara);
                  }}
                >
                  <X size={18} />
                </Link>
              ))}
          </div>
        </header>

        <p role="status" className="sr-only">
          {tela.tituloAcessivel}. Cena {indice + 1} de {telas.length}.
        </p>

        <nav
          aria-label="Navegação por cenas"
          className="absolute left-4 top-16 z-40 text-[var(--retro-texto)]"
        >
          {!parado && (
            <Button
              variant={null}
              size={null}
              className="sr-only focus-visible:not-sr-only focus-visible:bg-[var(--retro-papel)]"
              aria-pressed={pausaManual}
              onClick={() => setPausaManual((p) => !p)}
            >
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
          {indice < telas.length - 1 && (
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
            <PaginaAgregada
              key={tela.id}
              tela={tela}
              paleta={paleta}
              parado={parado || pausaManual}
              direcao={direcao}
            >
              <TempoDaCena.Provider value={relogio.tempo}>
                {tela.tipo === "abertura" && (
                  <IntroAbertura
                    revisita={jaAbriu}
                    parado={parado}
                    nome={tela.nome ?? ""}
                    comecando={tela.comecando}
                    papel={tela.papel}
                    convite={[inicio, fecho]}
                    saudacao={saudacaoDaAbertura(tela.saudacao)}
                    onFaseChange={setFase}
                  />
                )}
                {tela.tipo !== "abertura" && (
                  <Preludio
                    inicio={inicio}
                    fecho={fecho}
                    espera={espera}
                    parado={parado}
                  >
                    {tela.tipo === "capa_capitulo" && (
                      <CenaCapaCapitulo tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "numeros_trilha" && (
                      <CenaNumerosTrilha tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "tempo_juntos" && (
                      <CenaTempoJuntos
                        tela={tela}
                        parado={parado}
                        desktop={ritmoDesktop}
                      />
                    )}
                    {tela.tipo === "horas" && (
                      <CenaHorasAgregada tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "conector_liza" && (
                      <CenaConectorLiza tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "assuntos" && (
                      <CenaAssuntosAgregada tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "persona" && (
                      <CenaPersonaAgregada tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "sentimentos" && (
                      <CenaSentimentosTemas tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "registros" && (
                      <CenaRegistrosEditorial tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "competencias" && (
                      <CenaCompetencias tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "roda" && (
                      <CenaRodaAgregada tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "plano" && (
                      <CenaPlanoMetas tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "combinados" && (
                      <CenaCombinadosAgregado
                        tela={tela}
                        parado={parado}
                        onContinuar={sairDaPilha}
                      />
                    )}
                    {tela.tipo === "fecho_capitulo" && (
                      <CenaFechoCapitulo tela={tela} parado={parado} />
                    )}
                    {tela.tipo === "card" && (
                      <CenaCardFinalAgregado
                        parado={parado}
                        payload={tela.payload}
                        destaques={tela.destaques}
                        onRipple={dispararRipplePalco}
                      />
                    )}
                  </Preludio>
                )}
              </TempoDaCena.Provider>
            </PaginaAgregada>
          </AnimatePresence>
        </motion.div>
      </motion.div>

      <AnimatePresence>
        {leitura && (
          <motion.div
            key="modo-leitura-agregado"
            className="fixed inset-0 z-30 h-full w-full"
            initial={{ opacity: parado ? 1 : 0, y: parado ? 0 : 20 }}
            animate={{
              opacity: 1,
              y: 0,
              transition: { duration: parado ? 0 : 0.3, ease: CURVA },
            }}
            exit={{
              opacity: 0,
              y: parado ? 0 : 14,
              transition: { duration: parado ? 0 : 0.2, ease: [0.4, 0, 1, 1] },
            }}
          >
            <ModoLinearAgregado
              cenas={cenas}
              sairPara={sairPara}
              ocultarFechar={ocultarFechar}
              onVoltarStories={() => trocarLeitura(false)}
              onVerCartazes={() => {
                const destino = telas.findIndex((t) => t.tipo === "card");
                if (destino >= 0) {
                  setDirecao(destino < indice ? -1 : 1);
                  setIndice(destino);
                  setJaAbriu(true);
                }
                trocarLeitura(false);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.main>
  );
}
