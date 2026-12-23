"use client";

import { useContext, useEffect, useMemo, useRef } from "react";
import { NumeroVivo } from "./numero-vivo";
import {
  ESPERA_CONTAGEM_MS,
  passoDaContagem,
  seguirContagem,
} from "./contagem-curva";
import { Ingressos } from "./ingressos";
import { ArteCalendario, ArteEncontros } from "./arte-encontros";
import { LinhaRevelada } from "./texto-em-cena";
import { TempoDaCena } from "./use-batida";
import {
  cronogramaFolhas,
  duracaoTempoJuntosMs,
  mesesEntre,
  parsearDataCalendario,
} from "./calendario-dados";
import { dividirTexto } from "@/lib/retrospectiva-paginas";
import { duracaoTexto } from "@/lib/retrospectiva-momentos";
import {
  conclusaoDaTela,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import { ConclusaoDaCena } from "./conclusao-da-cena";
import styles from "./cena-encontros.module.css";

/**
 * A contagem leva 600 ms de espera + isto, qualquer que seja o total, para a
 * barra de progresso e a cena fecharem juntas. Vale para encontros e sessões.
 */
export const DURACAO_CONTAGEM_MS = 2600;

/** Instante (ms de cena) em que o contador pousa no total. */
export const FIM_CONTAGEM_MS = ESPERA_CONTAGEM_MS + DURACAO_CONTAGEM_MS;

/** Tempo que a cena precisa: as folhas voando, o pouso e uma pausa de leitura. */
export function duracaoCenaTempoJuntosMs(
  tela: Extract<TelaAgregada, { tipo: "tempo_juntos" }>,
) {
  return duracaoTempoJuntosMs(tela.inicio, tela.fim);
}

// ---------------------------------------------------------------- rede

export type PontoRede = { x: number; y: number };

export const LARGURA_REDE = 320;
const MARGEM_X = 22;
const MARGEM_TOPO = 34;
const MARGEM_BASE = 40;
const PASSO_LINHA = 66;

/** Quantas fileiras a trilha ocupa: legível de 1 a ~40 pontos. */
export function fileirasDaRede(n: number) {
  return n <= 6 ? 1 : n <= 12 ? 2 : n <= 21 ? 3 : n <= 32 ? 4 : 5;
}

/**
 * Posições determinísticas da trilha: serpenteia de fileira em fileira (ida e
 * volta) com uma ondulação suave fixa, nunca aleatória entre renders.
 */
export function posicoesDaRede(n: number): {
  pontos: PontoRede[];
  altura: number;
  raio: number;
} {
  const fileiras = fileirasDaRede(n);
  const porFileira = Math.ceil(n / fileiras);
  const passoX =
    porFileira > 1 ? (LARGURA_REDE - 2 * MARGEM_X) / (porFileira - 1) : 0;
  const onda = fileiras === 1 ? 16 : 11;
  const pontos: PontoRede[] = Array.from({ length: n }, (_, k) => {
    const f = Math.floor(k / porFileira);
    const j = k % porFileira;
    const ida = f % 2 === 0;
    const coluna = ida ? j : porFileira - 1 - j;
    const x =
      porFileira > 1 ? MARGEM_X + coluna * passoX : LARGURA_REDE / 2;
    const y =
      MARGEM_TOPO + f * PASSO_LINHA + onda * Math.sin(k * 1.35 + f * 0.9);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  });
  const altura = MARGEM_TOPO + (fileiras - 1) * PASSO_LINHA + MARGEM_BASE + onda;
  const raio = n === 1 ? 11 : n <= 14 ? 7.5 : n <= 27 ? 5.6 : 4.4;
  return { pontos, altura, raio };
}

type Bezier = [PontoRede, PontoRede, PontoRede, PontoRede];

/** Curva suave (Catmull-Rom em Bézier) do ponto k ao k+1. */
function segmentoDaRede(pontos: PontoRede[], k: number): Bezier {
  const p1 = pontos[k],
    p2 = pontos[k + 1];
  const p0 = pontos[k - 1] ?? p1,
    p3 = pontos[k + 2] ?? p2;
  const f = (n: number) => Math.round(n * 10) / 10;
  return [
    p1,
    { x: f(p1.x + (p2.x - p0.x) / 6), y: f(p1.y + (p2.y - p0.y) / 6) },
    { x: f(p2.x - (p3.x - p1.x) / 6), y: f(p2.y - (p3.y - p1.y) / 6) },
    p2,
  ];
}

export function trechoDaRede(pontos: PontoRede[], k: number) {
  const [a, b, c, d] = segmentoDaRede(pontos, k);
  return `M${a.x} ${a.y}C${b.x} ${b.y} ${c.x} ${c.y} ${d.x} ${d.y}`;
}

/** A trilha inteira como um único traço, de ponto a ponto. */
export function trilhaDaRede(pontos: PontoRede[]) {
  return pontos
    .slice(1)
    .map((_, k) => trechoDaRede(pontos, k))
    .map((d, k) => (k === 0 ? d : d.replace(/^M[^C]*/, "")))
    .join("");
}

function comprimentoDoSegmento([a, b, c, d]: Bezier) {
  let total = 0,
    x = a.x,
    y = a.y;
  for (let i = 1; i <= 24; i++) {
    const t = i / 24,
      u = 1 - t;
    const px = u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x;
    const py = u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y;
    total += Math.hypot(px - x, py - y);
    x = px;
    y = py;
  }
  return total;
}

/**
 * Régua da caneta: comprimento percorrido (0 a 1 do traço) para cada posição
 * do contador, com o ponto k exatamente em `posicao = k`. Entre dois pontos
 * a interpolação é cúbica monótona, então a velocidade da caneta não dá
 * trancos onde os trechos mudam de comprimento.
 */
export function reguaDaCaneta(pontos: PontoRede[]) {
  const n = pontos.length;
  const acumulado = [0];
  for (let k = 0; k < n - 1; k++)
    acumulado.push(
      acumulado[k] + comprimentoDoSegmento(segmentoDaRede(pontos, k)),
    );
  const total = acumulado[n - 1] || 1;
  const L = acumulado.map((v) => v / total);
  const d = (k: number) => L[k + 1] - L[k];
  const tangente = L.map((_, k) => {
    if (n < 2) return 0;
    const m =
      k === 0 ? d(0) : k === n - 1 ? d(k - 1) : (d(k - 1) + d(k)) / 2;
    const teto =
      3 * Math.min(k > 0 ? d(k - 1) : Infinity, k < n - 1 ? d(k) : Infinity);
    return Math.min(m, teto);
  });
  return (posicao: number) => {
    // O ponto 1 acende em posicao = 1; antes disso a caneta não desceu.
    const p = posicao - 1;
    if (p <= 0 || n < 2) return 0;
    if (p >= n - 1) return 1;
    const k = Math.floor(p),
      t = p - k;
    const t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * L[k] +
      (t3 - 2 * t2 + t) * tangente[k] +
      (-2 * t3 + 3 * t2) * L[k + 1] +
      (t3 - t2) * tangente[k + 1]
    );
  };
}

/** Quantos pontos estão acesos no instante `ms`: é o número que o contador mostra. */
export function pontosAcesos(ms: number, total: number) {
  return passoDaContagem(ms, total, DURACAO_CONTAGEM_MS).atual;
}

function dataCurta(iso: string, comAno: boolean) {
  const d = parsearDataCalendario(iso);
  if (!d) return null;
  return `${Number(d.dia)} ${d.mesCurto.toLowerCase()}${comAno ? ` ${d.ano}` : ""}`;
}

/**
 * Rótulos das pontas ("1º encontro · 12 fev" e "14º · 29 out"). Sem data
 * conhecida, o rótulo fica só com a ordem: nunca inventamos o dia.
 */
export function rotulosDaRede(
  total: number,
  primeira: string | null | undefined,
  ultima: string | null | undefined,
) {
  if (total < 1) return { primeiro: null, ultimo: null };
  const p = primeira?.slice(0, 10) ?? null;
  const u = ultima?.slice(0, 10) ?? null;
  const cruzaAno = !!p && !!u && p.slice(0, 4) !== u.slice(0, 4);
  const dp = p ? dataCurta(p, cruzaAno) : null;
  const du = u ? dataCurta(u, cruzaAno) : null;
  const primeiro = dp ? `1º encontro · ${dp}` : "1º encontro";
  if (total === 1) return { primeiro, ultimo: null };
  return { primeiro, ultimo: du ? `${total}º · ${du}` : `${total}º encontro` };
}

function RedeDeEncontros({
  total,
  primeira,
  ultima,
  parado,
}: {
  total: number;
  primeira: string | null | undefined;
  ultima: string | null | undefined;
  parado: boolean;
}) {
  const tempo = useContext(TempoDaCena);
  const raiz = useRef<SVGSVGElement>(null);
  const animar = !!tempo && !parado && total > 0;
  const { pontos, altura, raio } = useMemo(
    () => posicoesDaRede(total),
    [total],
  );
  const rotulos = useMemo(
    () => rotulosDaRede(total, primeira, ultima),
    [total, primeira, ultima],
  );
  const regua = useMemo(() => reguaDaCaneta(pontos), [pontos]);
  useEffect(() => {
    const svg = raiz.current;
    if (!svg || !tempo || !animar) return;
    const dots = Array.from(svg.querySelectorAll<SVGElement>("[data-ponto]"));
    const caneta = svg.querySelector<SVGElement>("[data-caneta]");
    const extras = Array.from(
      svg.querySelectorAll<SVGElement>("[data-ponto-extra]"),
    );
    const marcar = (el: Element, ligado: boolean) => {
      if (ligado) el.setAttribute("data-acesa", "");
      else el.removeAttribute("data-acesa");
    };
    let ultimoAtual = -1;
    // Mesmo relógio e mesma régua do NumeroVivo: o ponto k acende no quadro
    // em que a caneta chega nele, que é quando o contador marca k.
    return seguirContagem(tempo, DURACAO_CONTAGEM_MS, (ms) => {
      const { atual, posicao } = passoDaContagem(ms, total, DURACAO_CONTAGEM_MS);
      if (atual !== ultimoAtual) {
        dots.forEach((el, i) => marcar(el, i + 1 <= atual));
        extras.forEach((el) => {
          marcar(el, Number(el.getAttribute("data-ponto-extra")) <= atual);
        });
        ultimoAtual = atual;
      }
      if (caneta) {
        const feito = regua(posicao);
        caneta.style.strokeDashoffset = String(1 - feito);
        caneta.style.visibility = feito > 0 ? "visible" : "hidden";
      }
    });
  }, [tempo, animar, total, regua]);

  if (total < 1) return null;
  const aceso = animar ? undefined : "";
  const trilha = trilhaDaRede(pontos);
  const primeiroPonto = pontos[0];
  const ultimoPonto = pontos[total - 1];
  const ancora = (p: PontoRede) =>
    total === 1 ? "middle" : p.x < LARGURA_REDE / 2 ? "start" : "end";
  const rx = (p: PontoRede) =>
    ancora(p) === "middle"
      ? p.x
      : ancora(p) === "start"
        ? Math.max(4, p.x - raio)
        : Math.min(LARGURA_REDE - 4, p.x + raio);
  return (
    <svg
      ref={raiz}
      className={styles.rede}
      viewBox={`0 0 ${LARGURA_REDE} ${altura}`}
      data-rede-encontros={total}
      data-estatico={!animar || undefined}
      aria-hidden
    >
      {total > 1 && (
        <>
          <path className={styles.trilhaFraca} d={trilha} />
          <path
            className={styles.ligacao}
            d={trilha}
            pathLength={1}
            data-caneta=""
            data-acesa={aceso}
          />
        </>
      )}
      {pontos.map((p, i) => (
        <circle
          key={i}
          className={styles.ponto}
          cx={p.x}
          cy={p.y}
          r={raio}
          data-ponto={i + 1}
          data-acesa={aceso}
        />
      ))}
      <circle
        className={styles.halo}
        cx={ultimoPonto.x}
        cy={ultimoPonto.y}
        r={raio + 6}
        data-ponto-extra={total}
        data-acesa={aceso}
      />
      {rotulos.primeiro && (
        <text
          className={styles.rotulo}
          x={rx(primeiroPonto)}
          y={primeiroPonto.y - raio - 11}
          textAnchor={ancora(primeiroPonto)}
          data-ponto-extra={1}
          data-acesa={aceso}
        >
          {rotulos.primeiro}
        </text>
      )}
      {rotulos.ultimo && (
        <text
          className={styles.rotulo}
          x={rx(ultimoPonto)}
          y={ultimoPonto.y + raio + 21}
          textAnchor={ancora(ultimoPonto)}
          data-ponto-extra={total}
          data-acesa={aceso}
        >
          {rotulos.ultimo}
        </text>
      )}
    </svg>
  );
}

// ---------------------------------------------------------------- cenas

export function CenaNumerosTrilha({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "numeros_trilha" }>;
  parado: boolean;
}) {
  const sessao = tela.trilha === "especialista";
  const assuntos = tela.destaque === "assuntos";
  const quantidade = tela.numeros?.realizados ?? 0;
  const unidade = sessao
    ? quantidade === 1
      ? "sessão"
      : "sessões"
    : quantidade === 1
      ? "encontro"
      : "encontros";
  const { temas, primeira, ultima } = useMemo(() => {
    const lista = tela.trilhaMomento?.encontros ?? [];
    const dias = lista.flatMap((e) => (e.data ? [e.data] : []));
    const temas = [
      ...new Set(lista.flatMap((e) => (e.tema?.trim() ? [e.tema.trim()] : []))),
    ].flatMap((t) => dividirTexto(t, 90));
    return {
      temas,
      primeira: lista[0]?.data ?? dias[0] ?? null,
      ultima: lista.at(-1)?.data ?? dias.at(-1) ?? null,
    };
  }, [tela.trilhaMomento]);
  const mostrarLista = (assuntos || sessao) && temas.length > 0;
  const rede = !sessao && !assuntos && quantidade > 0;
  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.retrato} data-lista={mostrarLista || undefined}>
        <div className={styles.cabeca}>
          {rede ? (
            <RedeDeEncontros
              total={quantidade}
              primeira={primeira}
              ultima={ultima}
              parado={parado}
            />
          ) : (
            <div className={styles.objeto}>
              <ArteEncontros sessao={sessao} />
            </div>
          )}
          {!assuntos && (
            <h2 className={styles.total}>
              <strong data-longo={quantidade >= 100 || undefined}>
                <NumeroVivo
                  valor={quantidade}
                  parado={parado}
                  duracao={DURACAO_CONTAGEM_MS}
                />
              </strong>
              <LinhaRevelada parado={parado} atraso={0.38}>
                {sessao && tela.papel === "mentor"
                  ? `${unidade} como especialista`
                  : unidade}
              </LinhaRevelada>
            </h2>
          )}
        </div>
        {mostrarLista ? (
          <Ingressos temas={temas} parado={parado} sessao={sessao} />
        ) : (
          <ConclusaoDaCena texto={conclusaoDaTela(tela)} atraso={2.5} parado={parado} />
        )}
      </div>
    </section>
  );
}

const MES_LONGO = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  timeZone: "UTC",
});

function mesPorExtenso(iso: string, comAno: boolean) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return null;
  return `${MES_LONGO.format(d)}${comAno ? ` de ${iso.slice(0, 4)}` : ""}`;
}

/** "de fevereiro a outubro" (mesmo ano, sem ano) ou com ano quando cruza. */
export function periodoPorExtenso(inicio: string, fim: string) {
  const cruza = inicio.slice(0, 4) !== fim.slice(0, 4);
  const a = mesPorExtenso(inicio, cruza);
  const b = mesPorExtenso(fim, cruza);
  if (!a || !b) return null;
  if (inicio.slice(0, 7) === fim.slice(0, 7)) return `em ${a}`;
  return `de ${a} a ${b}`;
}

export function CenaTempoJuntos({
  tela,
  parado,
  desktop = false,
}: {
  tela: Extract<TelaAgregada, { tipo: "tempo_juntos" }>;
  parado: boolean;
  desktop?: boolean;
}) {
  const meses = useMemo(
    () => mesesEntre(tela.inicio, tela.fim),
    [tela.inicio, tela.fim],
  );
  const texto = duracaoTexto(tela.duracao);
  const [numero, ...resto] = texto.split(" ");
  const periodo = periodoPorExtenso(tela.inicio, tela.fim);
  const { duracaoMs, pousoMs } = cronogramaFolhas(meses.length, desktop);
  const valor = Number(numero);
  // A frase do período chega junto com o pouso da última folha.
  const pouso = Math.max(0.3, (pousoMs - 350) / 1000);
  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.retrato}>
        <div className={styles.cabeca}>
          {meses.length > 0 && (
            <div className={styles.objeto}>
              <ArteCalendario meses={meses} parado={parado} desktop={desktop} />
            </div>
          )}
          <h2 className={styles.total}>
            <span className="sr-only">{texto}</span>
            <strong aria-hidden>
              {Number.isFinite(valor) ? (
                <NumeroVivo valor={valor} parado={parado} duracao={duracaoMs} />
              ) : (
                numero
              )}
            </strong>
            <span aria-hidden>
              <LinhaRevelada parado={parado} atraso={0.3}>
                {resto.join(" ")}
              </LinhaRevelada>
            </span>
          </h2>
        </div>
        {periodo && (
          <p className={styles.sub}>
            <LinhaRevelada parado={parado} atraso={pouso}>
              {`de mentoria, ${periodo}.`}
            </LinhaRevelada>
          </p>
        )}
        <ConclusaoDaCena texto={conclusaoDaTela(tela)} atraso={pouso + 1.1} parado={parado} />
      </div>
    </section>
  );
}
