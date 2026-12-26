import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { Lifebuoy } from "@phosphor-icons/react/dist/ssr";
import { DuplaAvatares } from "@/components/dupla-avatares";
import { HighlightText } from "@/components/highlight-text";
import { progressoTrilha } from "@/lib/ciclo";
import { cn } from "@/lib/utils";

// ============================================================
// A linha canônica de dupla (/duplas e fila de acompanhamento).
// Anatomia fixa, uma gramática só:
//   estado · jovem (e o mentor embaixo) · um motivo · encontros n/total
//   · UMA ação contextual + ⋯ para o resto; a linha inteira abre a ficha.
// Superfície neutra: a cor de status fica só no estado e nos quadrados.
// Só apresenta: quem calcula a situação é `saudeDoRecorte`/`saudadeDaDupla`.
// ============================================================

/** A grade das colunas. Responde ao CONTAINER da linha (container query), não
 *  à tela: a home põe a lista numa coluna estreita e ali a grade estoura.
 *  Abaixo de 56rem (@4xl) a linha empilha, como no celular. Colunas de borda
 *  com largura FIXA: cada linha é o próprio container, então uma coluna `auto`
 *  desalinharia a tabela. O cabeçalho da lista usa a mesma grade e gap. */
export const GRID_DUPLA_LG =
  "@4xl:grid-cols-[112px_minmax(228px,1.2fr)_minmax(0,1.4fr)_128px_212px]";

export type PessoaLinha = {
  id: string;
  nome: string;
  nome_social?: string | null;
  avatar_path?: string | null;
  email?: string | null;
  /** Gravatar confirmado no server — ver DuplaAvatares/Pessoa. */
  gravatar_url?: string | null;
};

/** Tom da situação: risco e atenção pedem ação; "neutro" é a dupla em dia
 *  (sem cor de status); "pausa" cobre pausada e concluída. */
export type TomSituacao = "risco" | "atencao" | "neutro" | "pausa";

export const PILL_SITUACAO: Record<TomSituacao, string> = {
  risco: "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]",
  atencao: "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]",
  neutro: "border-border bg-muted text-foreground",
  pausa: "border-[var(--pausa-border)] bg-[var(--pausa-bg)] text-[var(--pausa-text)]",
};

export const PONTO_SITUACAO: Record<TomSituacao, string | null> = {
  risco: "bg-[var(--danger)]",
  atencao: "bg-[var(--warn)]",
  neutro: null,
  pausa: "bg-[var(--pausa)]",
};

export const TEXTO_SITUACAO: Record<TomSituacao, string> = {
  risco: "text-[var(--danger-text)]",
  atencao: "text-[var(--warn-text)]",
  neutro: "text-muted-foreground",
  pausa: "text-muted-foreground",
};

const QUADRADO_ON: Record<TomSituacao, string> = {
  risco: "bg-[var(--danger)]",
  atencao: "bg-[var(--warn)]",
  neutro: "bg-muted-foreground",
  pausa: "bg-[var(--pausa)]",
};

/** Os quadradinhos de encontro: um por encontro da trilha, marcados os
 *  realizados; o traço mostra o esperado até hoje (só em dupla ativa). */
export type ProgressoDupla = {
  total: number;
  /** passos do guia cobertos — vem de `passosRealizadosDe` (na trilha de
   *  especialista é o rank, nunca o `numero` cru da tentativa) */
  realizados: readonly number[];
  /** trilha de especialista: o contador e o aria falam de sessão, não de
   *  encontro (a régua é a mesma — feitos/total, REALIZA-498) */
  sessao?: boolean;
  esperado?: number | null;
  /** texto à direita do "n de N": "esperado 4", "em pausa", "sessões" */
  legenda?: string;
};

export type DuplaLinhaProps = {
  mentor: PessoaLinha;
  mentorado: PessoaLinha;
  situacao: { rotulo: string; tom: TomSituacao };
  /** pedido de apoio aberto: pill à parte, nunca troca a situação */
  apoio?: { detalhe?: string; semDono?: boolean } | null;
  /** memória curta do que já foi feito ("lembrete enviado…") */
  meta?: string | null;
  /** contexto que não entra na linha (turma, auxiliar): no `title` dos nomes */
  dica?: string | null;
  /** os motivos separados por " · ", o mais grave primeiro: a linha mostra
   *  esse e conta os demais */
  motivo?: string | null;
  progresso?: ProgressoDupla | null;
  /** fatos de apoio que não entram no primeiro olhar: abrem junto dos
   *  motivos excedentes */
  mais?: string[];
  /** o que `mais` guarda, para o rótulo dizer o que abre */
  rotuloMais?: string;
  /** avisos e saídas extras da linha, embaixo do motivo */
  nota?: ReactNode;
  /** a UMA ação contextual: Lembrar, Chamar, Registrar, Concluir rito */
  acao?: ReactNode;
  /** o ⋯ real: o caller monta (DuplaLinhaMenu com as ações que os dados
   *  dele sustentam) */
  menu?: ReactNode;
  fichaHref: string;
  /** primeiro nome do mentorado, pro aria-label do "Ver ficha" */
  fichaNome: string;
  /** índice do stagger (--i) */
  i?: number;
  /** busca ativa — os trechos casados nos nomes ganham <mark> */
  marca?: string;
  className?: string;
};

export function DuplaLinha({
  mentor,
  mentorado,
  situacao,
  apoio,
  meta,
  dica,
  motivo,
  progresso,
  mais = [],
  rotuloMais = "detalhes",
  nota,
  acao,
  menu,
  fichaHref,
  fichaNome,
  i = 0,
  marca,
  className,
}: DuplaLinhaProps) {
  const realizados = new Set(progresso?.realizados ?? []);
  const feitos = realizados.size;
  const total = progresso?.total ?? 0;
  const esperadoPct =
    progresso && progresso.esperado != null && total > 0
      ? Math.min(progresso.esperado / total, 1)
      : null;
  const [principal, ...demais] = motivo?.split(" · ") ?? [];
  const extras = [...demais, ...mais];
  const rotuloExtras = [
    demais.length > 0 && `+${demais.length} ${demais.length === 1 ? "motivo" : "motivos"}`,
    mais.length > 0 && rotuloMais,
  ]
    .filter(Boolean)
    .join(" e ");
  const nomeMentor = mentor.nome_social ?? mentor.nome;
  const nomeJovem = mentorado.nome_social ?? mentorado.nome;

  // o wrapper é o container: a linha e seus filhos leem a largura dele, não a
  // da tela. Em uma lista de cards o wrapper tem a largura da lista inteira.
  return (
    <div className="@container">
      <div
        style={{ "--i": Math.min(i, 10) } as CSSProperties}
        className={cn(
          "relative animate-enter flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted/50",
          // container largo: a grade densa; estreito: a mesma linha empilhada do celular
          // coluna de 2/3: nomes e ação lado a lado, motivo e progresso idem
          "@xl:grid @xl:grid-cols-[minmax(0,1fr)_11rem]",
          "@4xl:grid @4xl:gap-x-3 @4xl:gap-y-0 @4xl:rounded-none @4xl:border-0 @4xl:bg-transparent @4xl:px-5 @4xl:py-3",
          GRID_DUPLA_LG,
          className
        )}
      >
        {/* card inteiro abre a ficha (stretched link, REALIZA-241): cobre a
            linha em z-10 — inclusive os discos do avatar, que são relative
            por estilo. Só os controles de verdade (ação, ⋯) e a pill de
            apoio com title sobem pra z-20; o "Ver ficha" visual é decorativo
            — 1 tab por card */}
        <Link
          href={fichaHref}
          prefetch={false}
          aria-label={`Ver ficha da dupla de ${fichaNome}`}
          className="absolute inset-0 z-10 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring @4xl:rounded-none"
        />
        {/* estado e apoio: sempre escritos; em dia não ganha cor */}
        <div className="order-1 flex min-w-28 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-sm @xl:col-span-2 @4xl:col-span-1 @4xl:min-w-0 @4xl:order-none @4xl:flex-col @4xl:items-start">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap",
              TEXTO_SITUACAO[situacao.tom]
            )}
          >
            {PONTO_SITUACAO[situacao.tom] && (
              <span aria-hidden className={cn("size-2 rounded-full", PONTO_SITUACAO[situacao.tom])} />
            )}
            {situacao.rotulo}
          </span>
          {apoio && (
            <span
              title={apoio.detalhe}
              className="relative z-20 inline-flex items-center gap-1 whitespace-nowrap text-xs text-[var(--info-text)]"
            >
              <Lifebuoy size={13} aria-hidden />
              {apoio.semDono ? "Apoio pedido, ninguém assumiu" : "Apoio pedido"}
              {apoio.detalhe && <span className="sr-only">, {apoio.detalhe}</span>}
            </span>
          )}
        </div>

        {/* o jovem é quem a equipe procura: vem em cima e em destaque. No DOM
            a ordem segue mentor e jovem, a mesma que o leitor de tela ouve */}
        <div className="order-3 flex min-w-0 basis-full items-center gap-2.5 @4xl:order-none @4xl:basis-auto">
          <DuplaAvatares mentor={mentor} mentorado={mentorado} size={32} />
          <div className="min-w-0" title={dica ?? undefined}>
            <p className="flex flex-col-reverse">
              <span className="text-xs text-muted-foreground">
                com {marca ? <HighlightText texto={nomeMentor} query={marca} /> : nomeMentor}
              </span>
              <span className="text-base leading-snug font-semibold">
                <span className="sr-only"> e </span>
                {marca ? <HighlightText texto={nomeJovem} query={marca} /> : nomeJovem}
              </span>
            </p>
            {dica && <span className="sr-only">{dica}</span>}
            {meta && (
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground" title={meta}>
                {meta}
              </p>
            )}
          </div>
        </div>

        {/* um motivo só, o mais grave; o resto abre com um toque */}
        <div className="order-4 min-w-0 basis-full text-sm leading-snug @xl:order-5 @4xl:order-none @4xl:basis-auto">
          <p
            className={cn("line-clamp-2", !principal && "text-muted-foreground")}
            title={principal}
          >
            {principal ?? "Sem pendências"}
          </p>
          {extras.length > 0 && (
            // z-20: acima do link esticado do card
            <details className="relative z-20 w-fit max-w-full text-xs text-muted-foreground">
              <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4 md:pointer-fine:min-h-6">
                {rotuloExtras.charAt(0).toUpperCase() + rotuloExtras.slice(1)}
              </summary>
              <ul className="space-y-1 pb-1">
                {extras.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </details>
          )}
          {nota && (
            <div className="flex flex-wrap items-center gap-x-3 text-muted-foreground">{nota}</div>
          )}
        </div>

        {/* encontros: um quadrado por encontro da trilha */}
        <div
          className={cn(
            "order-5 min-w-0 flex-1 @xl:order-6 @4xl:order-none",
            !progresso && "@max-4xl:hidden"
          )}
        >
          {progresso && (
            <div title={progresso.legenda}>
              <p className="text-xs text-muted-foreground tabular-nums">
                {progressoTrilha({
                  esp: progresso.sessao === true,
                  feitos,
                  total,
                  curta: true,
                })}
              </p>
              <div className="relative mt-1 max-w-40">
                <div
                  role="img"
                  aria-label={`${progressoTrilha({ esp: progresso.sessao === true, feitos, total })}${
                    esperadoPct != null ? `, esperados ${progresso.esperado} até hoje` : ""
                  }`}
                  className="flex h-2 gap-px"
                >
                  {Array.from({ length: total }, (_, n) => (
                    <span
                      key={n}
                      className={cn(
                        "min-w-0 flex-1 rounded-[2px] bg-muted shadow-[inset_0_0_0_1px_var(--border)]",
                        realizados.has(n + 1) && QUADRADO_ON[situacao.tom]
                      )}
                    />
                  ))}
                </div>
                {esperadoPct != null && (
                  <span
                    aria-hidden
                    className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded bg-foreground/50"
                    style={{ left: `${esperadoPct * 100}%` }}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* ação contextual e ⋯, acima do link esticado. No celular a ação
            fecha o cartão, ao lado do progresso */}
        <div className="order-6 ml-auto flex items-center justify-end gap-1.5 @xl:order-4 @4xl:order-none @4xl:ml-0">
          {/* o botão compartilhado esconde o rótulo no celular: aqui ele
              aparece escrito e com alvo de 44 px */}
          {acao != null && (
            <span className="relative z-20 [&_button]:min-h-11 [&_button]:w-auto [&_button]:px-3 [&_button>span]:inline md:pointer-fine:[&_button]:min-h-8">
              {acao}
            </span>
          )}
          {menu != null && <span className="relative z-20">{menu}</span>}
        </div>
      </div>
    </div>
  );
}
