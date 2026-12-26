"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, DownloadSimple, PencilSimple } from "@phosphor-icons/react";
import { RelatorioCanvas } from "@/components/relatorio-canvas";
import { RelatorioLinksMenu } from "@/components/relatorio-links-menu";
import { salvarCampoRelatorio } from "@/lib/actions";
import {
  catalogoDe,
  textoCelula,
  type AlvoRelatorio,
  type DuplaFonte,
  type GranularidadeRelatorio,
  type InscricaoFilaTurma,
  type PessoaFonte,
  type RelatorioConfig,
  type RelatorioLinkItem,
} from "@/lib/relatorio";
import {
  FILTROS_PAPEL,
  linhasPorPapel,
  type FiltroPapel,
  type PessoaEquipe,
} from "@/lib/relatorios/filtro-papel";
import { turmaCurta } from "@/lib/turma";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { escolha } from "@/components/ui/escolha";
import { filterChipCls } from "@/components/ui/filter-chip";
import { FiltrosButton } from "@/components/ui/filtros-button";
import { FormSurface } from "@/components/form-surface";
import type { Cronograma } from "@/lib/types";

function csvDownload(nome: string, header: string[], linhas: string[][]) {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = "﻿" + [header, ...linhas].map((l) => l.map(esc).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  a.click();
  URL.revokeObjectURL(url);
}

/** Saída animada de coluna: o id segue em `colunas` ~170ms marcado como
 *  "saindo" pro fade-out do canvas rodar antes da remoção real. Um pouco
 *  maior que o duration-150 da saída — a célula some já transparente.
 *  ENTRADA marca o id só durante o fade+slide (200ms) — a classe precisa
 *  estar na célula no mount, e sair depois não replaya nada. */
const SAIDA_COLUNA_MS = 170;
const ENTRADA_COLUNA_MS = 220;

/** As planilhas que não são a grade: cada uma mora na sua aba de
 *  /relatorios/operacionais, com o botão de baixar. */
const OUTRAS_PLANILHAS = [
  { aba: "aderencia", nome: "Aderência" },
  { aba: "assinaturas", nome: "Assinaturas" },
  { aba: "interacoes", nome: "Interações" },
  { aba: "solicitacoes", nome: "Especialistas" },
  { aba: "encerramento", nome: "Encerramento" },
  { aba: "formularios", nome: "Formulários" },
];

const LINK_PLANILHA =
  "inline-flex min-h-11 items-center text-sm underline underline-offset-4 decoration-border hover:decoration-foreground focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring md:pointer-fine:min-h-8";

export function RelatorioBuilder({
  turmas,
  duplas,
  profs,
  mentorados,
  inscricoes,
  cronogramas,
  templates,
  links,
  turmaInicial,
  equipe,
  papelInicial,
}: {
  turmas: string[];
  /** deep-link ?turma= — já validada contra `turmas` pela página. */
  turmaInicial?: string;
  duplas: DuplaFonte[];
  profs: PessoaFonte[];
  mentorados: PessoaFonte[];
  // fila "Sem dupla" de todas as turmas (já `aguardando`); escopada pela
  // turma selecionada aqui no cliente
  inscricoes: InscricaoFilaTurma[];
  // seletores dos recortes 'ciclo'/'assinaturas' do dialog de publicação
  cronogramas: Pick<Cronograma, "id" | "nome" | "turma">[];
  templates: { slug: string; titulo: string }[];
  // painel "Compartilhar" (201) — os links publicados, do server via página
  links: RelatorioLinkItem[];
  equipe: PessoaEquipe[];
  /** deep-link ?papel= — já validado pela página */
  papelInicial: FiltroPapel | null;
}) {
  // turma inicial = deep-link ?turma= quando válido, senão a mais recente
  // com dados (a página ordena desc); sem nenhuma, cai em "todas"
  const [turma, setTurma] = useState<string>(
    turmaInicial ?? turmas[0] ?? "todas"
  );
  const [gran, setGran] = useState<GranularidadeRelatorio>("pessoas");
  const [papel, setPapel] = useState<FiltroPapel | null>(papelInicial);
  const [colunas, setColunas] = useState<string[]>(() => catalogoDe("pessoas").map((c) => c.id));
  // colunas em transição animada — "entrando" monta com fade+slide (a marca
  // cai depois da animação), "saindo" segue na grade até o fade-out terminar
  const [saindo, setSaindo] = useState<ReadonlySet<string>>(new Set());
  const [entrando, setEntrando] = useState<ReadonlySet<string>>(new Set());
  const colTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const [editando, setEditando] = useState(false);
  const [filtrando, setFiltrando] = useState(false);
  // edições gravadas aplicadas por cima dos dados do server — a célula
  // atualiza na hora e o overlay sobrevive até a revalidação trazer o
  // mesmo valor de volta (sobrescrever o server com o que acabou de gravar
  // é convergente, não otimista)
  const [editLocal, setEditLocal] = useState<Map<string, Partial<PessoaFonte>>>(new Map());

  const catalogo = catalogoDe(gran);
  const cfg: RelatorioConfig = {
    turma: turma === "todas" ? null : turma,
    granularidade: gran,
    colunas,
  };
  const profsMap = useMemo(
    () =>
      new Map(
        profs.map((p) => {
          const e = editLocal.get(`profiles:${p.id}`);
          return [p.id, e ? { ...p, ...e } : p];
        })
      ),
    [profs, editLocal]
  );
  const mentsMap = useMemo(
    () =>
      new Map(
        mentorados.map((m) => {
          const e = editLocal.get(`mentorados:${m.id}`);
          return [m.id, e ? { ...m, ...e } : m];
        })
      ),
    [mentorados, editLocal]
  );
  // fila "Sem dupla" da turma selecionada ("todas" junta as filas de todas —
  // coerente com a grade de duplas, que também não filtra)
  const fila = useMemo(
    () =>
      turma === "todas"
        ? inscricoes
        : inscricoes.filter((i) => i.turma === turma),
    [inscricoes, turma]
  );
  // filtro na URL sem ida ao servidor: recarregar ou mandar o endereço
  // devolve a mesma visão
  const naUrl = (chave: string, valor: string | null) => {
    const url = new URL(window.location.href);
    if (valor) url.searchParams.set(chave, valor);
    else url.searchParams.delete(chave);
    window.history.replaceState(null, "", url);
  };
  const trocarPapel = (p: FiltroPapel | null) => {
    setPapel(p);
    naUrl("papel", p);
  };

  // ~60 linhas — reordenar/montar direto no render é ínfimo. paraApp traz os
  // metadados internos (__alvos/__links) que o resumo público nunca recebe.
  const linhas = linhasPorPapel(papel, cfg, duplas, profsMap, mentsMap, equipe, {
    cronogramas,
    paraApp: true,
    fila,
  });
  const colVisiveis = catalogo.filter((c) => colunas.includes(c.id));

  // timers de transição de coluna pendentes morrem junto com o componente
  useEffect(
    () => () => {
      for (const t of colTimers.current.values()) clearTimeout(t);
    },
    []
  );

  const limparTimerCol = (id: string) => {
    const t = colTimers.current.get(id);
    if (t) clearTimeout(t);
    colTimers.current.delete(id);
  };

  const trocarGran = (g: GranularidadeRelatorio) => {
    // transições em curso pertencem ao catálogo antigo — zeram junto
    if (g === "duplas") trocarPapel(null);
    for (const t of colTimers.current.values()) clearTimeout(t);
    colTimers.current.clear();
    setSaindo(new Set());
    setEntrando(new Set());
    setGran(g);
    setColunas(catalogoDe(g).map((c) => c.id));
    setEditando(false);
  };

  const toggleCol = (id: string) => {
    limparTimerCol(id);
    if (saindo.has(id)) {
      // clicar durante a saída cancela a remoção — a coluna fica
      setSaindo((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
      return;
    }
    if (colunas.includes(id)) {
      // sai: se ainda estava entrando, a marca de entrada cai junto — as
      // classes de entrada e saída disputariam a mesma propriedade
      setEntrando((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
      setSaindo((s) => new Set(s).add(id));
      colTimers.current.set(
        id,
        setTimeout(() => {
          colTimers.current.delete(id);
          setColunas((prev) => prev.filter((c) => c !== id));
          setSaindo((s) => {
            const n = new Set(s);
            n.delete(id);
            return n;
          });
        }, SAIDA_COLUNA_MS)
      );
    } else {
      // entra: monta já com a classe de fade+slide; a marca cai depois da
      // animação — remover a classe pós-mount não replaya nada
      setEntrando((s) => new Set(s).add(id));
      setColunas((prev) => [...prev, id]);
      colTimers.current.set(
        id,
        setTimeout(() => {
          colTimers.current.delete(id);
          setEntrando((s) => {
            const n = new Set(s);
            n.delete(id);
            return n;
          });
        }, ENTRADA_COLUNA_MS)
      );
    }
  };

  // a publicação congela o recorte no config SALVO do link (170/201): o que
  // o builder mostra agora é o que vira o relatório público — e nada além.
  // O "Compartilhar" da toolbar lê este objeto a cada abertura do dialog —
  // mudou a grade, muda o recorte importado (o form re-semeia no remount).
  // `linhas` alimenta o chip de escopo no rodapé do dialog.
  const configInicialLink = {
    tipo: "grade" as const,
    turma: cfg.turma,
    granularidade: cfg.granularidade,
    colunas: cfg.colunas,
    linhas: linhas.length,
  };

  /** Ponte canvas → action: devolve a mensagem de erro (toast na célula) ou
   *  null — no sucesso o valor normalizado entra no overlay local e o
   *  montarLinhas do próximo render já mostra o gravado em toda célula que
   *  deriva dele (o `par` do colega, o contato composto…). */
  const salvarCampo = useCallback(
    async (alvo: AlvoRelatorio, novo: string): Promise<string | null> => {
      try {
        const res = await salvarCampoRelatorio(alvo.tabela, alvo.id, alvo.campo, novo);
        if ("error" in res) return res.error ?? "Não foi possível concluir. Tente de novo.";
        setEditLocal((prev) => {
          const next = new Map(prev);
          const k = `${alvo.tabela}:${alvo.id}`;
          next.set(k, { ...next.get(k), [alvo.campo]: res.valor ?? null });
          return next;
        });
        return null;
      } catch {
        return "Sem conexão. Tente de novo.";
      }
    },
    []
  );

  const nLinhas = linhas.length;
  const contagem =
    gran === "duplas"
      ? nLinhas === 1 ? "dupla" : "duplas"
      : nLinhas === 1 ? "pessoa" : "pessoas";
  const ocultas = catalogo.length - colVisiveis.length;
  const resumo = [
    turma === "todas" ? "Todas as turmas" : turmaCurta(turma),
    gran === "pessoas"
      ? (FILTROS_PAPEL.find((f) => f.id === papel)?.rotulo ?? "sem a equipe")
      : null,
    `${colVisiveis.length} colunas`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-5">
      {/* primeiro a escolha por nome; recortes e colunas moram em Filtros */}
      <div>
        <div role="group" aria-label="Planilha" className="flex flex-wrap items-center gap-2">
          {(["pessoas", "duplas"] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={gran === g}
              onClick={() => gran !== g && trocarGran(g)}
              className={cn(escolha(gran === g), "min-w-32 text-base md:pointer-fine:min-h-11")}
            >
              {g === "pessoas" ? "Planilha de pessoas" : "Planilha de duplas"}
            </button>
          ))}
        </div>
        <ul aria-label="Outras planilhas" className="mt-2 flex flex-wrap items-center gap-x-4">
          {OUTRAS_PLANILHAS.map((o) => (
            <li key={o.aba}>
              <Link
                href={`/relatorios/operacionais?aba=${o.aba}`}
                prefetch={false}
                className={LINK_PLANILHA}
              >
                {o.nome}
              </Link>
            </li>
          ))}
          <li>
            <Link
              href="/relatorios/operacionais"
              prefetch={false}
              className={cn(LINK_PLANILHA, "text-muted-foreground")}
            >
              Outros relatórios
            </Link>
          </li>
        </ul>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div aria-live="polite">
          <p className="text-[1.75rem] leading-tight font-semibold tracking-tight tabular-nums sm:text-[2rem]">
            {nLinhas} {contagem}
          </p>
          <p className="text-sm text-muted-foreground">{resumo}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() =>
              csvDownload(
                `relatorio-${turma.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${gran}${papel ? `-${papel.replace("_", "-")}` : ""}.csv`,
                colVisiveis.map((c) => c.label),
                linhas.map((l) => colVisiveis.map((c) => textoCelula(l, c.id)))
              )
            }
          >
            <DownloadSimple size={16} aria-hidden />{" "}
            {gran === "pessoas" ? "Baixar pessoas" : "Baixar duplas"}
          </Button>
          <FiltrosButton
            ativos={(papel ? 1 : 0) + (ocultas > 0 ? 1 : 0)}
            onClick={() => setFiltrando(true)}
          />
          {/* o link público não conhece o filtro de papel: publicaria
              outra lista que não a da tela */}
          {!papel && (
            <RelatorioLinksMenu
              links={links}
              turmas={turmas}
              cronogramas={cronogramas}
              templates={templates}
              configInicial={configInicialLink}
            />
          )}
          <button
            type="button"
            aria-pressed={editando}
            title="Corrige nome, e-mail, WhatsApp, cidade e UF direto nas células"
            onClick={() => setEditando((v) => !v)}
            className={filterChipCls(editando)}
          >
            {editando ? (
              <Check size={13} aria-hidden />
            ) : (
              <PencilSimple size={13} aria-hidden />
            )}
            {editando ? "Concluir edição" : "Editar cadastros"}
          </button>
        </div>
        {editando && (
          <p className="basis-full animate-in fade-in text-sm text-muted-foreground duration-150">
            Toque numa célula pra editar. Enter confirma, Esc desfaz.
          </p>
        )}
        {papel && (
          <p className="basis-full text-xs text-muted-foreground">
            Para compartilhar por link, limpe o filtro de papel.
          </p>
        )}
      </div>

      <FormSurface
        open={filtrando}
        onOpenChange={setFiltrando}
        titulo="Filtros"
        footer={
          <Button type="button" onClick={() => setFiltrando(false)}>
            Ver planilha
          </Button>
        }
      >
        <div className="space-y-5">
          <fieldset>
            <legend className="text-sm">Turma</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {[...turmas, "todas"].map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={turma === t}
                  onClick={() => {
                    setTurma(t);
                    naUrl("turma", t);
                  }}
                  className={escolha(turma === t)}
                  title={t !== "todas" ? t : undefined}
                >
                  {t === "todas" ? "Todas" : turmaCurta(t)}
                </button>
              ))}
            </div>
          </fieldset>

          {gran === "pessoas" && (
            <fieldset>
              <legend className="text-sm">Papel</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {FILTROS_PAPEL.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={papel === f.id}
                    onClick={() => trocarPapel(papel === f.id ? null : f.id)}
                    className={escolha(papel === f.id)}
                  >
                    {f.rotulo}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {!papel && "Sem papel marcado, a tabela padrão não traz a equipe."}
                {(papel === "coordenacao" || papel === "todos") &&
                  "A coordenação aparece em qualquer turma."}
                {papel === "mentor_especialista" &&
                  "Especialista sem dupla aparece em qualquer turma."}
              </p>
            </fieldset>
          )}

          <fieldset>
            <legend className="text-sm">Colunas</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {catalogo.map((c) => {
                // saindo já lê como desligado — a coluna desmonta quando o
                // fade termina, mas o botão vira "off" no toque
                const on = colunas.includes(c.id) && !saindo.has(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCol(c.id)}
                    aria-pressed={on}
                    className={escolha(on)}
                  >
                    {on && <Check size={12} weight="bold" aria-hidden />}
                    {c.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>
      </FormSurface>

      {/* canvas livre */}
      <div className="-mx-4 border-y border-border bg-card/40 px-4 py-3 sm:-mx-6 sm:px-6">
        <RelatorioCanvas
          key={`${turma}-${gran}-${papel}`}
          colunas={colVisiveis}
          linhas={linhas}
          storageKey={`${turma}-${gran}${papel ? `-${papel}` : ""}`}
          editavel={editando}
          colunasEntrando={entrando}
          colunasSaindo={saindo}
          onSalvarCampo={salvarCampo}
        />
      </div>
    </div>
  );
}
