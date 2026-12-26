// Identidade visual da turma (REALIZA-200 · mock v1a "banner de perfil"):
// port do PessoaBanner pra turma — campo ink, tinta própria, sigla fantasma
// gigante, emblema-dial com N traços e linha de dados mono. O card junta o
// banner ao bloco funcional "semana do encontro N" e à faixa de stats; a
// página de detalhe reusa o mesmo banner como capa do perfil.
//
// Tinta por turma: T1 = lima e T2 = âmbar (a gramática aprovada no mock);
// de T3 em diante alterna uma paleta extra, e texto livre fora do padrão
// ("E2E Turma de teste") distribui por hash do label — nunca recicla o par
// lima/âmbar pra não fingir ser T1/T2. A cor NÃO vaza pros pills/chips de
// outras telas: identidade vive aqui, o PillTurma neutro segue valendo.
//
// A exibição deriva de `turma`/`nome` via @/lib/turma — o valor cru segue
// sendo a chave de igualdade (duplas.turma, filtros, snapshots).

import type { CSSProperties } from "react";
import Link from "next/link";
import { hashSeed } from "@/lib/banner";
import { dowCurto } from "@/components/agenda-partes";
import {
  eventoDaSemana,
  formatDiaMes,
  formatMesAbrev,
  toDateStr,
  type EventoDatado,
} from "@/lib/ciclo";
import { turmaAno, turmaCurta, turmaLonga, turmaNumero } from "@/lib/turma";
import type { VinculoCronograma } from "@/lib/queries-cronogramas";
import type {
  CicloEvento,
  Cronograma,
  EncontroStatus,
} from "@/lib/types";
import { StatusBadge } from "@/components/cronograma-status-badge";
import { cn } from "@/lib/utils";

// ---------- tinta por turma ----------

type Tinta = {
  /** cor da marca — relevo, sigla fantasma, emblema, ícone e faixa-base */
  tt: string;
  /** versão escura pra texto/detalhe sobre o soft (e glifo sobre o tt) */
  ink: string;
  /** fundo tintado (bloco funcional, chip da sigla) */
  soft: string;
  /** borda do tint */
  border: string;
  /** os três de superfície no tema escuro (REALIZA-234): soft/ink/border
   *  claros estouram no card escuro — a superfície escurece fundo e a
   *  tinta de texto clareia, mantendo o matiz. `tt`/`ink` não mudam: a
   *  tinta cheia já lê bem nos dois regimes e o glifo sobre ela segue
   *  escuro. */
  softDark: string;
  inkDark: string;
  borderDark: string;
};

const TINTA_1: Tinta = {
  tt: "var(--brand-lime)",
  ink: "hsl(78 60% 17%)",
  soft: "hsl(78 56% 93%)",
  border: "hsl(78 45% 78%)",
  softDark: "hsl(78 30% 13%)",
  inkDark: "hsl(78 65% 76%)",
  borderDark: "hsl(78 28% 27%)",
};
const TINTA_2: Tinta = {
  tt: "var(--role-mentorado)",
  ink: "hsl(43 85% 20%)",
  soft: "hsl(48 90% 93%)",
  border: "hsl(46 75% 74%)",
  softDark: "hsl(44 36% 14%)",
  inkDark: "hsl(46 80% 74%)",
  borderDark: "hsl(45 32% 27%)",
};
/** T3+ / fora do padrão — matizes já tokenizados no app, fora do par T1/T2
 *  (azul do eixo info, violeta e teal da série chart). */
const TINTAS_EXTRA: Tinta[] = [
  {
    tt: "hsl(207 82% 45%)",
    ink: "hsl(207 82% 26%)",
    soft: "hsl(207 82% 94%)",
    border: "hsl(207 62% 80%)",
    softDark: "hsl(207 55% 15%)",
    inkDark: "hsl(207 80% 76%)",
    borderDark: "hsl(207 45% 30%)",
  },
  {
    tt: "hsl(262 45% 48%)",
    ink: "hsl(262 45% 27%)",
    soft: "hsl(262 60% 94%)",
    border: "hsl(262 40% 82%)",
    softDark: "hsl(262 32% 17%)",
    inkDark: "hsl(262 65% 82%)",
    borderDark: "hsl(262 30% 32%)",
  },
  {
    tt: "hsl(174 62% 32%)",
    ink: "hsl(174 62% 18%)",
    soft: "hsl(174 55% 92%)",
    border: "hsl(174 40% 78%)",
    softDark: "hsl(174 42% 13%)",
    inkDark: "hsl(174 55% 70%)",
    borderDark: "hsl(174 32% 25%)",
  },
];

/** As vars de superfície da tinta nos dois regimes — aplica no elemento
 *  que pinta fundo/borda/texto tintado e o `dark:` troca pra versão
 *  escura (`bg-[var(--t-soft)]` + `dark:bg-[var(--t-soft-d)]`). */
function varsTinta(t: Tinta): CSSProperties {
  return {
    "--t-soft": t.soft,
    "--t-soft-d": t.softDark,
    "--t-ink": t.ink,
    "--t-ink-d": t.inkDark,
    "--t-bd": t.border,
    "--t-bd-d": t.borderDark,
  } as CSSProperties;
}

/** Tinta da turma — determinística pelo label: T1 lima / T2 âmbar fixos;
 *  T3+ numeração segue alternando a paleta extra; fora do padrão distribui
 *  por hash do texto (estável, nunca chuta lima/âmbar). O número passa por
 *  parse antes do match — "T01"/"t1" resolvem pra T1, não pra cor solta. */
export function tintaTurma(turma: string | null | undefined): Tinta {
  const n = turmaNumero(turma);
  const num = /^\d+$/.test(n) ? Number(n) : null;
  if (num === 1) return TINTA_1;
  if (num === 2) return TINTA_2;
  const i = num != null ? num - 3 : hashSeed(turma ?? "");
  const len = TINTAS_EXTRA.length;
  return TINTAS_EXTRA[((i % len) + len) % len];
}

const DOW_PLURAL = [
  "Domingos",
  "Segundas",
  "Terças",
  "Quartas",
  "Quintas",
  "Sextas",
  "Sábados",
];

/** Linha de dados da turma — o ano sai do título e fica aqui,
 *  pequeno ("CICLO 2026/2027 · TERÇAS · SEMANA DO ENC. 5/16"). O dia da
 *  semana é o modal das datas oficiais (o "às terças" do mock — ainda não
 *  há campo de dia/hora no cronograma, então deriva; turma com datas
 *  espalhadas não ganha o trecho). */
export function linhaDadosTurma(
  c: Cronograma,
  eventos: CicloEvento[],
  hoje: Date
): string {
  const ano = turmaAno(c.turma);
  const total = eventos.filter(
    (e) => e.tipo === "encontro" && e.numero != null
  ).length;
  const vig = eventoDaSemana(eventos, hoje);
  const porDow = new Map<number, number>();
  for (const e of eventos) {
    if (e.tipo === "encontro" && e.data) {
      const g = new Date(`${e.data}T12:00:00`).getDay();
      porDow.set(g, (porDow.get(g) ?? 0) + 1);
    }
  }
  const modal = [...porDow.entries()].sort((a, b) => b[1] - a[1])[0];
  return [
    ano ? `Ciclo ${ano}` : c.turma || "Cronograma",
    c.nome,
    modal && modal[1] >= 2 ? DOW_PLURAL[modal[0]] : null,
    c.status === "rascunho"
      ? "Em preparação"
      : c.status === "encerrado"
        ? "Encerrado"
        : vig?.numero != null
          ? `Semana do enc. ${vig.numero}/${total}`
          : `${total} encontros`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "ter 7/out" — com hoje/amanhã quando a data é a da semana corrente. */
function quandoEncontro(data: string, hojeStr: string): string {
  const d = `${dowCurto(data)} ${Number(data.slice(8, 10))}/${formatMesAbrev(data)}`;
  const amanha = toDateStr(
    new Date(Date.parse(`${hojeStr}T12:00:00Z`) + 86400000)
  );
  return data === hojeStr
    ? `hoje, ${d}`
    : data === amanha
      ? `amanhã, ${d}`
      : d;
}

/** Chip da sigla na cor da turma — só aparece quando a sigla difere do nome
 *  ("T1" junto de "Turma 1"); fora do padrão seria eco do próprio nome. */
export function SiglaTurma({
  turma,
  className,
}: {
  turma: string;
  className?: string;
}) {
  const sigla = turmaCurta(turma);
  if (!sigla || sigla === turmaLonga(turma)) return null;
  const tinta = tintaTurma(turma);
  return (
    <span
      // decorativo ao lado do nome — sem aria-hidden o nome acessível do
      // heading virava "Turma 1 T1" (sigla duplicada)
      aria-hidden
      className={cn(
        "rounded-md border px-1.5 py-0.5 align-[2px] text-xs font-extrabold",
        "border-[var(--t-bd)] bg-[var(--t-soft)] text-[var(--t-ink)]",
        "dark:border-[var(--t-bd-d)] dark:bg-[var(--t-soft-d)] dark:text-[var(--t-ink-d)]",
        className
      )}
      style={varsTinta(tinta)}
    >
      {sigla}
    </span>
  );
}

/** Encontros que contam como "semana coberta" no bloco funcional — a dupla
 *  tem a semana coberta quando o nº vigente tem row marcada ou já
 *  realizada; nao_aconteceu/cancelado deixam a semana descoberta.
 *  Divergência intencional do "agendadas" do resumo da coordenação
 *  (agenda-coordenacao.ts), que conta só agendado/remarcado e reporta
 *  `realizaram` em balde próprio: aqui a métrica é cobertura da semana —
 *  quem já realizou também está coberto. */
const AGENDADO_OK: ReadonlySet<EncontroStatus> = new Set([
  "agendado",
  "remarcado",
  "realizado",
]);

/** Card da turma em /turmas: nome, em que semana está e o tamanho dela. O
 *  Link inteiro abre o cronograma, onde moram datas, duplas e eventos.
 *  `eventos`/`vinculos` já chegam recortados pro cronograma. */
export function TurmaCard({
  cronograma: c,
  eventos,
  vinculos,
  hoje,
}: {
  cronograma: Cronograma;
  /** eventosDoCronograma(eventos, c.id) — já recortado */
  eventos: CicloEvento[];
  /** vínculos das duplas que seguem este cronograma */
  vinculos: VinculoCronograma[];
  hoje: Date;
}) {
  const hojeStr = toDateStr(hoje);
  const ano = turmaAno(c.turma);
  // rascunho não tem semana e encerrado já fechou a régua
  const vig: EventoDatado | null =
    c.status === "ativo" ? eventoDaSemana(eventos, hoje) : null;
  const ativas = vinculos.filter((v) => v.status === "ativa");
  const cobertas =
    vig?.numero != null
      ? ativas.filter((v) =>
          v.encontros.some(
            (e) => e.numero === vig.numero && AGENDADO_OK.has(e.status)
          )
        ).length
      : null;
  // pessoas, não pares: quem tem duas duplas conta uma vez
  const nomes = (lista: string[]) =>
    new Set(lista.filter((n) => n && n !== "—")).size;
  const tamanho = [
    [vinculos.length, "dupla", "duplas"],
    [nomes(vinculos.map((v) => v.mentorNome)), "mentor", "mentores"],
    [nomes(vinculos.map((v) => v.mentoradoNome)), "jovem", "jovens"],
  ] as const;

  return (
    <Link
      href={`/turmas/${c.id}`}
      prefetch={false}
      className="flex h-full flex-col rounded-xl bg-card px-4 py-4 shadow-[var(--shadow-border)] transition-[box-shadow,translate] ease-snappy hover:-translate-y-px hover:shadow-[var(--shadow-border-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 text-lg font-semibold tracking-tight">
          {turmaLonga(c.turma)}
          <SiglaTurma turma={c.turma} className="ml-1.5" />
        </h2>
        <StatusBadge status={c.status} />
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {[
          ano && `Ciclo ${ano}`,
          c.inicio_em
            ? `${formatDiaMes(c.inicio_em)} → ${formatDiaMes(c.fim_em)}`
            : "sem datas definidas",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {vig?.numero != null && (
        <div className="mt-4">
          <p className="text-lg font-semibold tracking-tight">
            Semana do encontro {vig.numero}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {cobertas} de {ativas.length}{" "}
            {ativas.length === 1 ? "dupla marcou" : "duplas marcaram"} ·{" "}
            {quandoEncontro(vig.data, hojeStr)}
          </p>
        </div>
      )}

      <div
        role="group"
        aria-label={`Números da ${turmaLonga(c.turma)}`}
        className="mt-auto flex flex-wrap gap-x-4 pt-4 text-sm"
      >
        {tamanho.map(([n, um, varios]) => (
          <span key={um} className="tabular-nums">
            {n} {n === 1 ? um : varios}
          </span>
        ))}
      </div>
    </Link>
  );
}
