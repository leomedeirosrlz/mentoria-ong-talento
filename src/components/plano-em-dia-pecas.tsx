import type { ReactNode } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  CaretRight,
  CheckCircle,
  Clock,
} from "@phosphor-icons/react/dist/ssr";
import { PILL_SITUACAO, PONTO_SITUACAO, type TomSituacao } from "@/components/dupla-linha";
import { buttonVariants } from "@/components/ui/button";
import {
  diaCurto,
  diaMes,
  estadoLeituraPlano,
  type ResumoCombinado,
} from "@/lib/plano-combinado";
import { cn } from "@/lib/utils";

// Peças do "ficar em dia" (REALIZA-513) na gramática dos cards de dupla:
// pill de estado com rótulo, quadradinhos por encontro e superfície
// neutra. A cor de status mora só na pill e nos quadrados.

export function PillPlano({
  tom,
  children,
}: {
  tom: TomSituacao;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
        PILL_SITUACAO[tom]
      )}
    >
      {PONTO_SITUACAO[tom] && (
        <span aria-hidden className={cn("size-1.5 rounded-full", PONTO_SITUACAO[tom])} />
      )}
      {children}
    </span>
  );
}

/** Estado de um encontro na régua do plano. */
export type EstadoQuadrado =
  | "feito"
  | "plano"
  | "marcado"
  | "fora"
  | "vazio";

const QUADRADO: Record<EstadoQuadrado, string> = {
  feito: "bg-muted-foreground",
  plano: "bg-[var(--destaque)] shadow-[inset_0_0_0_1px_var(--destaque-borda)]",
  marcado: "bg-[var(--ok)]",
  fora: "bg-[var(--danger)]",
  vazio: "bg-muted shadow-[inset_0_0_0_1px_var(--border)]",
};

const LEGENDA: Record<EstadoQuadrado, string> = {
  feito: "feito",
  plano: "no plano",
  marcado: "com data",
  fora: "não cabe até o encerramento",
  vazio: "na data oficial",
};

/** Um quadrado por encontro da trilha, como na linha de dupla, com a
 *  legenda em texto (status nunca só por cor). */
export function QuadradosPlano({
  itens,
  rotulo,
  ocultarRotulo = false,
}: {
  itens: { numero: number; estado: EstadoQuadrado }[];
  /** "6 de 16 feitos" — texto acima da barra */
  rotulo: string;
  /** quando o rótulo já vive no cabeçalho da faixa, evita repetição mantendo aria-label */
  ocultarRotulo?: boolean;
}) {
  const presentes = (Object.keys(LEGENDA) as EstadoQuadrado[]).filter((e) =>
    itens.some((i) => i.estado === e)
  );
  const contagem = presentes
    .map((e) => `${itens.filter((i) => i.estado === e).length} ${LEGENDA[e]}`)
    .join(", ");
  return (
    <div>
      {!ocultarRotulo && (
        <p className="text-xs font-semibold tabular-nums">{rotulo}</p>
      )}
      <div
        role="img"
        aria-label={`${rotulo}: ${contagem}`}
        className={cn("flex h-2.5 gap-px", !ocultarRotulo && "mt-1.5")}
      >
        {itens.map((i) => (
          <span
            key={i.numero}
            className={cn("min-w-0 flex-1 rounded-[2px]", QUADRADO[i.estado])}
          />
        ))}
      </div>
      <ul
        aria-hidden
        className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
      >
        {presentes.map((e) => (
          <li key={e} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2 rounded-[2px]", QUADRADO[e])} />
            {LEGENDA[e]}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Os carimbos da dupla lado a lado (518 — aceite único): quem já
 *  respondeu e quem ainda não. Um aceite da dupla põe o combinado pra
 *  valer — o outro lado é avisado, não "fica devendo". Os chips só
 *  aparecem na proposta; no vigente quem combinou aparece na frase. */
export function AceitesPlano({
  resumo,
  mentor,
  jovem,
}: {
  resumo: ResumoCombinado;
  mentor: string;
  jovem: string;
}) {
  const lados = [
    { nome: mentor, papel: "mentor", ok: resumo.aceites.mentor },
    { nome: jovem, papel: "jovem", ok: resumo.aceites.mentorado },
  ];
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Respostas da dupla">
      {lados.map((l) => (
        <li
          key={l.papel}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs",
            l.ok
              ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
              : "border-border bg-muted/50 text-foreground"
          )}
        >
          {l.ok ? (
            <CheckCircle size={14} weight="fill" aria-hidden />
          ) : (
            <Clock size={14} aria-hidden />
          )}
          <span>
            <b className="font-semibold">{l.nome}</b>{" "}
            {l.ok ? "respondeu" : "ainda não respondeu"}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A régua do combinado em quadrados: feito, com data ou pendente — o
 *  rótulo conta o que a dupla já cumpriu (o "com data" dos pendentes
 *  segue na legenda). */
export function QuadradosCombinado({
  resumo,
  ocultarRotulo = false,
}: {
  resumo: ResumoCombinado;
  ocultarRotulo?: boolean;
}) {
  return (
    <QuadradosPlano
      rotulo={`${resumo.feitos} de ${resumo.total} feitos`}
      ocultarRotulo={ocultarRotulo}
      itens={resumo.passos.map((p) => ({
        numero: p.numero,
        estado:
          p.estado === "feito"
            ? "feito"
            : p.estado === "marcado"
              ? "marcado"
              : "plano",
      }))}
    />
  );
}

export type PerspectivaPlano = "mentor" | "jovem";

/** A frase do banner: o que falta agora, do ponto de vista de quem lê.
 *  518: um aceite da dupla põe o combinado pra valer — "falta o seu"
 *  só existe na proposta da equipe; no ativo, quem não carimbou foi
 *  avisado ("Fulano combinou"), nunca "faltam os dois". */
export function fraseDoCombinado(
  r: ResumoCombinado,
  p: PerspectivaPlano,
  outro: string
): { tom: TomSituacao; pill: string; texto: string; cta: string } {
  const estado = estadoLeituraPlano({
    status: r.status,
    meuLado: p === "mentor" ? "mentor" : "mentorado",
    aceites: r.aceites,
  });
  if (estado === "proposto_staff_falta_meu") {
    return {
      tom: "atencao",
      // a máquina devolve "falta_meu" só pra membro — o aceite que falta
      // é o de quem lê (019); a equipe lê a mesma espera como "da dupla"
      // na fila (textoDoMotivo), não aqui
      pill: "Falta o seu aceite",
      texto: `A equipe propôs um plano pra vocês ficarem em dia até ${diaMes(r.ate ?? "")}. Um aceite da dupla põe o plano pra valer; o outro lado é avisado.`,
      cta: "Ver e responder",
    };
  }
  if (estado === "proposto_staff_falta_outro") {
    return {
      tom: "neutro",
      pill: `Falta ${outro} responder`,
      texto: `Você já respondeu. Um aceite da dupla põe o plano pra valer; ${outro} foi avisado.`,
      cta: "Ver o plano",
    };
  }
  if (estado === "ativo_sem_minha_ciencia") {
    return {
      tom: "atencao",
      pill: "Plano valendo",
      texto: `${outro} combinou um plano pra vocês ficarem em dia até ${diaMes(r.ate ?? "")}${r.propostoEm ? `. Você foi avisado em ${diaMes(r.propostoEm.slice(0, 10))}` : ""} Se não servir pra você, dá pra contestar.`,
      cta: "Ver o plano",
    };
  }
  if (r.proximo) {
    return {
      tom: "neutro",
      pill: "Pra ficar em dia",
      texto: `Próximo: ${r.proximo.numero}º encontro, sugestão ${diaCurto(r.proximo.data)}.`,
      cta: "Confirmar data",
    };
  }
  return {
    tom: "neutro",
    pill: "Pra ficar em dia",
    texto: `Todos os encontros do plano têm data. Em dia em ${diaMes(r.ate ?? "")}.`,
    cta: "Ver o plano",
  };
}

/** Banner das homes (mentor e jovem): próximo passo e progresso do
 *  plano, com uma saída pro detalhe. Não repete a lista de passos. */
export function PlanoBanner({
  resumo,
  perspectiva,
  outro,
  href,
  titulo = "Plano para ficar em dia",
}: {
  resumo: ResumoCombinado;
  perspectiva: PerspectivaPlano;
  /** primeiro nome de quem está do outro lado da dupla */
  outro: string;
  href: string;
  titulo?: string;
}) {
  const f = fraseDoCombinado(resumo, perspectiva, outro);
  return (
    <section
      aria-label={titulo}
      className="rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--destaque-suave)] text-[var(--destaque-foreground)]"
        >
          <CalendarCheck size={20} />
        </span>
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <h3 className="text-sm font-semibold">{titulo}</h3>
            <PillPlano tom={f.tom}>{f.pill}</PillPlano>
          </div>
          <p className="text-sm text-pretty">{f.texto}</p>
          <QuadradosCombinado resumo={resumo} />
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        <Link
          href={href}
          className={cn(
            buttonVariants({ variant: f.tom === "atencao" ? "default" : "outline", size: "sm" }),
            "group min-h-11 sm:min-h-8"
          )}
        >
          {f.cta}
          <CaretRight aria-hidden className="transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </section>
  );
}
