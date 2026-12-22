"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Cards, ShareNetwork, X } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LizaBlob } from "@/components/liza/liza-blob";
import type {
  CartaoEdicao,
  CenaSpec,
  CenaSpecMomento,
} from "@/lib/retrospectiva-edicao-cenas";
import type { RetroMomento } from "@/lib/retrospectiva-momentos";
import { duracaoTexto } from "@/lib/retrospectiva-momentos";
import { medidaDeTempo } from "@/lib/retrospectiva-stories";
import { leituraDasCompetencias } from "@/lib/retrospectiva-competencias";
import { rotuloTemaAvaliacao } from "@/lib/ciclo";
import { fraseDoApelido } from "@/lib/retrospectiva-conversas";
import {
  agruparCenasEmTelas,
  type DestaquesCartaoAgregado,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import { formatarPeriodoCartaz, tituloCartaz } from "./cartaz-agregado";
import { compartilharArquivo, gerarPngAgregado } from "./cartaz-compartilhar";
import { useMovimentoReduzido } from "./use-movimento-reduzido";

function dataCurta(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const data = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (!Number.isFinite(data.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(data);
}

function periodoTexto(
  inicio: string | null,
  fim: string | null,
): string | null {
  const a = dataCurta(inicio);
  const b = dataCurta(fim);
  if (a && b && a !== b) return `${a} a ${b}`;
  return a ?? b;
}

function MomentoCapaLinear({
  momento,
  numeroCapitulo,
  totalCapitulos,
}: {
  momento: RetroMomento & { tipo: "capa" };
  numeroCapitulo: number;
  totalCapitulos: number;
}) {
  const periodo = periodoTexto(momento.inicio, momento.fim);
  const trilha =
    momento.trilha === "especialista" ? "Trilha especialista" : "Mentoria";
  // S1: no mentor momento.jovem é null; nunca nomear jovem.
  const titulo =
    momento.jovem
      ? `${trilha} com ${momento.mentor}`
      : momento.trilha === "especialista" ? trilha : "Sua prática na mentoria";

  return (
    <header className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-[#c7e08a]">
        {totalCapitulos > 1 && (
          <span>
            Capítulo {numeroCapitulo} de {totalCapitulos}
          </span>
        )}
        {periodo && <span>{momento.datasParciais && "Datas conhecidas · "}{periodo}</span>}
        {momento.emAndamento && <span>Em andamento</span>}
      </div>
      <h2 className="text-2xl font-medium tracking-tight text-[#FAF8F0]">
        {titulo}
      </h2>
    </header>
  );
}

function MomentoLinear({
  item,
  numeroCapitulo,
  totalCapitulos,
  papel,
}: {
  item: CenaSpecMomento;
  numeroCapitulo: number;
  totalCapitulos: number;
  papel: "jovem" | "mentor";
}) {
  const momento = item.momento;
  switch (momento.tipo) {
    case "capa":
      return (
        <MomentoCapaLinear
          momento={momento}
          numeroCapitulo={numeroCapitulo}
          totalCapitulos={totalCapitulos}
        />
      );
    case "numeros":
      return (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-4xl font-semibold tabular-nums text-[#a0c644]">
            {momento.realizados}
          </span>
          <span className="text-sm text-white/75">
            {momento.total > momento.realizados && `de ${momento.total} `}
            {momento.sessao ? (momento.total === 1 ? "sessão" : "sessões") : (momento.total === 1 ? "encontro" : "encontros")}
            {momento.duracao ? ` · ${duracaoTexto(momento.duracao)}` : ""}
          </span>
        </div>
      );
    case "trilha":
      if (!momento.encontros.length) return null;
      if (!momento.encontros.some(e => e.tema)) {
        const datas = momento.encontros.flatMap(e => e.data ? [e.data] : []);
        if (!datas.length) return null;
        return (
          <ol aria-label="Dias de conversa" className="flex flex-wrap gap-2">
            {datas.map((data, i) => (
              <li key={i} className="border-b border-[#c7e08a]/40 py-2 font-mono text-sm text-[#c7e08a]">
                <time dateTime={data}>{dataCurta(data)}</time>
              </li>
            ))}
          </ol>
        );
      }
      return (
        <ol aria-label="Conversas com tema" className="divide-y divide-white/10 border-t border-white/10">
          {momento.encontros.filter(e => e.tema?.trim()).map((encontro) => (
            <li key={encontro.numero} className="flex gap-3 py-2 text-sm">
              <span className="w-20 shrink-0 font-mono text-xs tabular-nums text-[#c7e08a]">
                {dataCurta(encontro.data) ?? `#${encontro.numero}`}
              </span>
              <span className="text-white/85">{encontro.tema}</span>
            </li>
          ))}
        </ol>
      );
    case "registros":
      return (
        <div className="space-y-4">
          {momento.encontros.map((encontro) =>
            encontro.trechos.map((trecho, indice) => (
              <article
                key={`${encontro.numero}-${indice}`}
                className="space-y-1 border-b border-white/10 pb-3 last:border-b-0"
              >
                <p className="font-mono text-xs text-[#c7e08a]">
                  {momento.sessao ? "Sessão" : "Encontro"} {encontro.numero}
                  {trecho.rotulo ? ` · ${trecho.rotulo}` : ""}
                </p>
                <p className="text-sm leading-relaxed text-white/85">
                  {trecho.texto}
                </p>
              </article>
            )),
          )}
        </div>
      );
    case "sentimentos":
      if (
        momento.media == null &&
        momento.temasTop.length === 0 &&
        momento.pctAvanceiSim == null
      ) {
        return null;
      }
      return (
        <div className="space-y-2.5 text-sm text-white/80">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            {momento.media != null && (
              <p>
                Avaliação média:{" "}
                <strong className="font-mono tabular-nums text-[#FAF8F0]">
                  {momento.media.toFixed(1).replace(".", ",")} / 5
                </strong>{" "}
                ({momento.n} {momento.n === 1 ? "avaliação" : "avaliações"})
              </p>
            )}
            {momento.papel !== "mentor" && momento.pctAvanceiSim != null && (
              <p>
                <strong className="font-mono tabular-nums text-[#c7e08a]">
                  {momento.pctAvanceiSim}%
                </strong>{" "}
                sentindo avanço
              </p>
            )}
            {momento.papel !== "mentor" && momento.trajetoria && (
              <p className="font-mono text-xs text-white/65 tabular-nums">
                Trajetória {momento.trajetoria.primeiro} →{" "}
                {momento.trajetoria.ultimo}
              </p>
            )}
          </div>
          {momento.papel !== "mentor" && momento.temasTop.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {momento.temasTop.map((tema) => (
                <li
                  key={tema}
                  className="border-b border-[#a0c644]/35 py-1 text-xs font-medium text-[#e5f1c3]"
                >
                  {rotuloTemaAvaliacao(tema)}
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    case "competencias": {
      const { jaFacoBemInicio: ini, jaFacoBemFim: fim, total } = momento;
      if (total <= 0 || (ini == null && fim == null)) return null;
      const delta = ini != null && fim != null ? fim - ini : null;
      const cresceram = momento.itens
        ? leituraDasCompetencias(momento.itens).cresceram
        : [];
      return (
        <div className="space-y-2" data-competencias="true">
          <p className="font-mono text-xs text-[#c7e08a]">
            Competências em “já faço bem” (de {total})
          </p>
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm text-white/85">
            {ini != null && (
              <span>
                Início:{" "}
                <strong className="font-mono tabular-nums text-[#FAF8F0]">
                  {ini}/{total}
                </strong>
              </span>
            )}
            {fim != null && (
              <span>
                Leitura final:{" "}
                <strong className="font-mono tabular-nums text-[#a0c644]">
                  {fim}/{total}
                </strong>
              </span>
            )}
            {delta != null && delta !== 0 && (
              <span className="font-mono text-xs tabular-nums text-[#c7e08a]">
                {delta > 0 ? `+${delta}` : delta}
              </span>
            )}
          </div>
          {cresceram.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm text-white/85">Viraram “já faço bem”:</p>
              <ul className="space-y-1 text-sm text-[#FAF8F0]">
                {cresceram.map((c) => (
                  <li key={c.id} className="flex gap-2">
                    <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-[#FFD531]" />
                    <span>{c.rotulo}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );
    }
    case "roda":
      if (!momento.deltas.length && !momento.inicial && !momento.formal) {
        return null;
      }
      return (
        <div className="space-y-2">
          <p className="font-mono text-xs text-[#c7e08a]">Roda da Vida</p>
          {momento.deltas.length > 0 ? (
            <ul className="space-y-1 text-sm text-white/80">
              {momento.deltas.map((delta) => (
                <li
                  key={delta.id}
                  className="flex justify-between gap-4 border-b border-white/8 py-1"
                >
                  <span>{delta.label}</span>
                  <span className="font-mono tabular-nums text-[#c7e08a]">
                    {delta.de} → {delta.para}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/75">
              Roda da Vida registrada nesta etapa.
            </p>
          )}
        </div>
      );
    case "plano":
      return (
        <div className="space-y-2.5 text-sm text-white/85">
          {momento.total > 0 && (
            <p>
              Metas do plano:{" "}
              <strong className="font-mono tabular-nums text-[#a0c644]">
                {momento.atingidas} de {momento.total}
              </strong>{" "}
              atingidas
            </p>
          )}
          {momento.visao && (
            <blockquote className="border-y border-[#a0c644]/30 py-3 text-base leading-relaxed text-[#FAF8F0]">
              <span className="mb-1 block font-mono text-xs text-[#c7e08a]">
                Declaração de Visão
              </span>
              “{momento.visao}”
            </blockquote>
          )}
          {momento.lista.length > 0 && (
            <ul className="space-y-1 text-white/80">
              {momento.lista.map((meta, idx) => (
                <li key={`${meta.titulo}-${idx}`} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#a0c644]" />
                  <span>{meta.titulo}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    case "combinados":
      if (!momento.total) return null;
      return (
        <div className="space-y-1.5">
          <p className="text-sm text-white/80">
            Combinados:{" "}
            <strong className="font-mono tabular-nums text-[#a0c644]">
              {momento.feitos} de {momento.total}
            </strong>{" "}
            cumpridos
          </p>
          {momento.lista.length > 0 && (
            <ul className="space-y-1 pl-4 text-sm text-white/75 list-disc">
              {momento.lista.map((texto, indice) => (
                <li key={indice}>{texto}</li>
              ))}
            </ul>
          )}
        </div>
      );
    case "horas": {
      const medida = medidaDeTempo(momento.minutos);
      if (!medida) return null;
      return (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-4xl font-semibold tabular-nums text-[#a0c644]">
            {medida.valor}
          </span>
          <span className="text-sm text-white/75">
            {medida.legenda}
            {` · ${momento.encontros} ${momento.sessao ? (momento.encontros === 1 ? "sessão" : "sessões") : (momento.encontros === 1 ? "encontro" : "encontros")}`}
          </span>
        </div>
      );
    }
    case "assuntos":
      if (!momento.lista.length) return null;
      return (
        <div className="space-y-2">
          <p className="font-mono text-xs text-[#c7e08a]">Os assuntos das conversas</p>
          <ul className="divide-y divide-white/10 border-t border-white/10">
            {momento.lista.map((assunto) => (
              <li key={assunto.id} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                <span className="text-white/85">{assunto.tema}</span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-[#c7e08a]">
                  {assunto.encontros} {assunto.encontros === 1 ? "encontro" : "encontros"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "persona":
      return (
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-[#c7e08a]">O apelido de vocês</p>
          <p className="text-2xl font-medium tracking-tight text-[#FAF8F0]">{momento.nome}</p>
          <p className="text-sm leading-relaxed text-white/80">{fraseDoApelido(momento, papel)}</p>
        </div>
      );
    case "final":
      // O fecho já vem da narrativa. O estado fica na capa do capítulo.
      return null;
  }
}

function ConectorLinear({
  texto,
  parado,
}: {
  texto: string;
  parado: boolean;
}) {
  return (
    <div className="flex items-start gap-3.5 border-y border-white/10 py-4">
      <div className="size-10 shrink-0 pointer-events-none" aria-hidden>
        <LizaBlob
          responsivo
          tamanho={40}
          className="size-full min-w-0 min-h-0"
          estado="aberto"
          estatico={parado}
          seguirCursor={false}
        />
      </div>
      <p className="text-base font-medium leading-snug text-[#FAF8F0]">
        {texto}
      </p>
    </div>
  );
}

function CardLinear({
  payload,
  destaques,
  onVerCartazes,
}: {
  payload: CartaoEdicao;
  /** Destaques derivados das cenas (mesma conta do player), pro PNG sair
   *  igual ao da cena final dos stories. Ausente: sem botão compartilhar. */
  destaques?: DestaquesCartaoAgregado;
  onVerCartazes?: () => void;
}) {
  const [compartilhando, setCompartilhando] = useState(false);

  // O linear não monta canvas na tela: gera o PNG sob demanda com a mesma
  // impressão da cena final e a mesma ação de compartilhar/baixar dela.
  async function compartilhar() {
    if (!destaques || compartilhando) return;
    setCompartilhando(true);
    try {
      const png = await gerarPngAgregado(payload, destaques);
      await compartilharArquivo(png, tituloCartaz(payload));
    } catch {
      toast.error("Não foi possível salvar o cartaz. Tente de novo.");
    } finally {
      setCompartilhando(false);
    }
  }
  const descricao =
    payload.sessoesEspecialista > 0 && payload.encontrosDpp > 0
      ? `${payload.encontrosDpp} ${payload.encontrosDpp === 1 ? "encontro" : "encontros"} e ${payload.sessoesEspecialista} ${payload.sessoesEspecialista === 1 ? "sessão" : "sessões"}`
      : payload.sessoesEspecialista > 0
        ? payload.realizados === 1
          ? "sessão realizada"
          : "sessões realizadas"
        : payload.realizados === 1
          ? "encontro realizado"
          : "encontros realizados";

  return (
    <footer className="space-y-3 border-t border-[#a0c644]/35 pt-6 text-center">
      <p className="font-mono text-xs text-[#c7e08a]">
        {tituloCartaz(payload)}
      </p>
      <p className="text-4xl font-semibold tabular-nums text-[#FAF8F0]">
        {payload.realizados}
      </p>
      <p className="text-sm text-white/80">{descricao}</p>
      <p className="font-mono text-xs text-white/55">
        {formatarPeriodoCartaz(payload.periodo)}
        {payload.rotuloFase ? ` · ${payload.rotuloFase}` : ""}
      </p>
      {(destaques || onVerCartazes) && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {destaques && (
            <Button
              type="button"
              variant="outline"
              aria-label="Compartilhar cartaz"
              disabled={compartilhando}
              aria-busy={compartilhando || undefined}
              onClick={() => void compartilhar()}
              className="min-h-11 rounded-md border-[#a0c644]/50 bg-[#a0c644]/15 px-5 text-sm font-medium text-[#FAF8F0] hover:bg-[#a0c644]/25"
            >
              <ShareNetwork size={17} className="mr-2" aria-hidden />
              Compartilhar
            </Button>
          )}
          {onVerCartazes && (
            <Button
              type="button"
              variant="outline"
              onClick={onVerCartazes}
              className="min-h-11 rounded-md border-[#a0c644]/50 bg-[#a0c644]/15 px-5 text-sm font-medium text-[#FAF8F0] hover:bg-[#a0c644]/25"
            >
              <Cards size={17} className="mr-2" aria-hidden />
              Abrir cartazes para salvar PNG
            </Button>
          )}
        </div>
      )}
    </footer>
  );
}

export function ModoLinearAgregado({
  cenas,
  sairPara,
  ocultarFechar = false,
  onVoltarStories,
  onVerCartazes,
}: {
  cenas: CenaSpec[];
  sairPara: string;
  ocultarFechar?: boolean;
  onVoltarStories?: () => void;
  onVerCartazes?: () => void;
}) {
  const router = useRouter();
  const parado = useMovimentoReduzido();
  const papel =
    cenas.find((c): c is Extract<CenaSpec, { tipo: "card" }> => c.tipo === "card")?.payload.papel ?? "jovem";
  // Mesmos destaques que o player deriva das cenas para o cartaz final —
  // é daí que sai o PNG do botão compartilhar do card linear.
  const destaquesCartao = useMemo(
    () =>
      agruparCenasEmTelas(cenas).find(
        (t): t is Extract<TelaAgregada, { tipo: "card" }> => t.tipo === "card",
      )?.destaques,
    [cenas],
  );

  const capitulos = new Map<number, number>();
  const quebras = new Set<string>();
  let capituloAnterior = -1;
  for (const cena of cenas) {
    if (cena.indiceCapitulo != null) {
      if (!capitulos.has(cena.indiceCapitulo)) {
        capitulos.set(cena.indiceCapitulo, capitulos.size + 1);
      }
      if (cena.indiceCapitulo !== capituloAnterior) quebras.add(cena.chave);
      capituloAnterior = cena.indiceCapitulo;
    }
  }
  const totalCapitulos = capitulos.size;

  return (
    <div
      role="region"
      aria-label="Modo leitura da retrospectiva"
      className="relative h-full w-full overflow-y-auto bg-[#0B191B] text-[#FAF8F0]"
    >
      {(!ocultarFechar || onVoltarStories) && (
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-white/10 bg-[#0B191B]/90 px-4 py-3 backdrop-blur sm:px-6">
          {onVoltarStories ? (
            <Button
              type="button"
              variant="ghost"
              onClick={onVoltarStories}
              className="min-h-11 gap-2 rounded-md px-3 text-sm text-[#FAF8F0] hover:bg-white/10"
            >
              <ArrowLeft size={16} aria-hidden />
              Voltar aos stories
            </Button>
          ) : (
            <span className="font-mono text-xs text-[#c7e08a]">
              Retrospectiva
            </span>
          )}
          {!ocultarFechar && (
            <Link
              href={sairPara}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                router.push(sairPara);
              }}
              aria-label="Fechar retrospectiva"
              className="inline-flex size-11 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white/85 transition-colors hover:bg-black/55 hover:text-white"
            >
              <X size={18} aria-hidden />
            </Link>
          )}
        </header>
      )}
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 py-10 sm:px-8">
        {cenas.map((cena) => {
          if (cena.tipo === "momento" && cena.tipoMomento === "final") return null;
          const novoCapitulo = quebras.has(cena.chave);
          const numeroCapitulo =
            cena.indiceCapitulo != null
              ? (capitulos.get(cena.indiceCapitulo) ?? 1)
              : 1;
          const conteudo = (() => {
            switch (cena.tipo) {
              case "momento":
                return (
                  <MomentoLinear
                    item={cena}
                    numeroCapitulo={numeroCapitulo}
                    totalCapitulos={totalCapitulos}
                    papel={papel}
                  />
                );
              case "conector":
                return <ConectorLinear texto={cena.texto} parado={parado} />;
              case "copy":
                return (
                  <p className="text-base leading-relaxed text-white/85">
                    {cena.texto}
                  </p>
                );
              case "card":
                return (
                  <CardLinear
                    payload={cena.payload}
                    destaques={destaquesCartao}
                    onVerCartazes={onVerCartazes}
                  />
                );
            }
          })();
          if (!conteudo) return null;
          return (
            <section
              key={cena.chave}
              className={
                novoCapitulo && cena.tipo !== "momento" ? "pt-4" : undefined
              }
            >
              {conteudo}
            </section>
          );
        })}
      </div>
    </div>
  );
}
