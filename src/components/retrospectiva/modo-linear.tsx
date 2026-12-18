"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  Check,
  X,
} from "@phosphor-icons/react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EncontrosDoAssunto } from "./explorar-assuntos";
import {
  medidaDeTempo,
  type EncontroStory,
  type DadosStories,
} from "@/lib/retrospectiva-stories";

interface ModoLinearProps {
  dados: DadosStories;
  lembrancaEscolhida: EncontroStory | null;
  sairPara: string;
  onVerCartazes: () => void;
  onVoltarStories: () => void;
}

export function ModoLinear({
  dados,
  lembrancaEscolhida,
  sairPara,
  onVerCartazes,
  onVoltarStories,
}: ModoLinearProps) {
  const tempo = medidaDeTempo(dados.minutosEmDupla);
  const primeiro = dados.encontros[0];
  const feitos = dados.combinados.filter((c) => c.status === "feito");
  const emAberto = dados.combinados.filter((c) => c.status === "em_aberto");
  const maxAssunto = Math.max(
    1,
    ...dados.conversas.assuntos.map((a) => a.encontros),
  );

  const dataInicioTurma = dados.inicioTurma
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      }).format(new Date(dados.inicioTurma + "T12:00:00Z"))
    : null;

  return (
    <div
      role="region"
      aria-label="Modo leitura da retrospectiva"
      className="relative flex h-full w-full flex-col overflow-y-auto bg-[#0B191B] text-[#FAF8F0]"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 78% 36% at 50% -6%, rgba(159, 199, 67, 0.11), transparent 72%)",
      }}
    >
      {/* Cabeçalho fixo translúcido para manter navegação sempre acessível */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0B191B]/82 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <div className="min-w-0">
            <p className="truncate font-sans text-sm font-semibold tracking-tight text-[#FAF8F0] sm:text-base">
              {dados.comecando
                ? "Meu primeiro encontro no Realiza"
                : "Minha jornada no Realiza"}
            </p>
            <p className="mt-0.5 truncate text-xs text-white/55">
              {dados.nome} · {dados.periodo}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onVoltarStories}
              className="h-10 rounded-full border border-white/12 bg-white/[0.06] px-3.5 text-xs font-medium text-[#FAF8F0] transition-[background-color,transform] duration-150 hover:bg-white/[0.12] hover:text-white active:scale-[0.97]"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden />
              <span>Stories</span>
            </Button>
            <Link
              href={sairPara}
              aria-label="Fechar"
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon-sm" }),
                "size-10 rounded-full border border-white/12 bg-white/[0.06] text-white/80 transition-[background-color,color,transform] duration-150 hover:bg-white/[0.12] hover:text-white active:scale-[0.97]",
              )}
            >
              <X size={16} weight="bold" aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl flex-1 space-y-10 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-7 sm:space-y-12 sm:px-8 sm:pt-10">
        {primeiro && (
          <section className="space-y-2.5 border-b border-white/10 pb-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9FC743]">
              A primeira conversa
            </p>
            <h1 className="font-sans text-3xl font-semibold tracking-tight text-[#FAF8F0] sm:text-4xl">
              {primeiro.dataCurta}
            </h1>
            <p className="text-sm leading-relaxed text-white/80 sm:text-[15px]">
              Encontro {primeiro.numero} · {primeiro.tema}
            </p>
            {dataInicioTurma && (
              <p className="text-xs text-white/55">
                Início da turma em {dataInicioTurma}
              </p>
            )}
          </section>
        )}

        {!dados.comecando && (
          <section
            aria-label="Resumo em números"
            className="grid grid-cols-2 divide-x divide-white/10 rounded-2xl border border-white/10 bg-white/[0.03]"
          >
            <div className="px-5 py-5 sm:px-6 sm:py-6">
              <p className="font-mono text-4xl font-bold tracking-tight tabular-nums text-[#FFD633] sm:text-5xl">
                {dados.encontrosRealizados}
              </p>
              <p className="mt-1.5 text-xs font-medium text-white/70 sm:text-sm">
                encontros realizados
              </p>
            </div>
            {tempo && (
              <div className="px-5 py-5 sm:px-6 sm:py-6">
                <p className="font-mono text-4xl font-bold tracking-tight tabular-nums text-[#9FC743] sm:text-5xl">
                  {tempo.valor}
                </p>
                <p className="mt-1.5 text-xs font-medium text-white/70 sm:text-sm">
                  {tempo.legenda}
                </p>
              </div>
            )}
          </section>
        )}

        {!dados.comecando && dados.conversas.assuntos.length > 0 && (
          <section className="space-y-4 border-b border-white/10 pb-9">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-sans text-lg font-semibold tracking-tight text-[#FAF8F0] sm:text-xl">
                Os assuntos da dupla
              </h2>
              <span className="font-mono text-xs tabular-nums text-white/50">
                {dados.conversas.assuntos.length} temas
              </span>
            </div>

            <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
              {dados.conversas.assuntos.map((a) => {
                const fracao = Math.max(0.12, a.encontros / maxAssunto);
                return (
                  <details key={a.id} className="group">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-sm font-medium text-[#FAF8F0] transition-colors duration-150 hover:bg-white/[0.04] [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1 space-y-1.5">
                        <span className="block truncate">{a.tema}</span>
                        <span
                          aria-hidden
                          className="block h-1 w-full max-w-[160px] overflow-hidden rounded-full bg-white/10"
                        >
                          <span
                            className="block h-full origin-left rounded-full bg-[#9FC743]/75"
                            style={{ transform: `scaleX(${fracao})` }}
                          />
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2.5 text-xs text-white/65 tabular-nums">
                        <span>
                          {a.encontros}{" "}
                          {a.encontros === 1 ? "encontro" : "encontros"}
                        </span>
                        <CaretDown
                          size={14}
                          weight="bold"
                          aria-hidden
                          className="text-white/50 transition-transform duration-200 group-open:rotate-180"
                        />
                      </span>
                    </summary>
                    <div className="border-t border-white/8 bg-black/15 px-4 py-3.5 text-sm text-white/85">
                      <EncontrosDoAssunto
                        assunto={a}
                        encontros={dados.encontros}
                      />
                    </div>
                  </details>
                );
              })}
            </div>

            {dados.conversas.persona && (
              <p className="rounded-2xl border border-[#9FC743]/20 bg-[#9FC743]/[0.07] px-4 py-3.5 text-sm leading-relaxed text-white/88">
                <strong className="font-semibold text-[#FAF8F0]">
                  {dados.conversas.persona.nome}.
                </strong>{" "}
                {dados.conversas.persona.frase}
              </p>
            )}
          </section>
        )}

        {dados.combinados.length > 0 && (
          <section className="space-y-4 border-b border-white/10 pb-9">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-sans text-lg font-semibold tracking-tight text-[#FAF8F0] sm:text-xl">
                Combinados
              </h2>
              <p className="font-mono text-xs tabular-nums text-white/60">
                {feitos.length} feitos · {emAberto.length} em aberto
              </p>
            </div>
            <ul className="divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
              {dados.combinados.map((item) => {
                const concluido = item.status === "feito";
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-full border",
                          concluido
                            ? "border-[#9FC743] bg-[#9FC743]/20 text-[#9FC743]"
                            : "border-white/25 bg-transparent",
                        )}
                      >
                        {concluido && <Check size={12} weight="bold" />}
                      </span>
                      <span
                        className={cn(
                          "leading-snug",
                          concluido ? "text-[#FAF8F0]" : "text-white/75",
                        )}
                      >
                        {item.titulo}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px]",
                        concluido
                          ? "bg-[#9FC743]/15 text-[#b7de61]"
                          : "bg-white/8 text-white/60",
                      )}
                    >
                      {concluido ? "feito" : "em aberto"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {dados.roda && (
          <section className="space-y-4 border-b border-white/10 pb-9">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-sans text-lg font-semibold tracking-tight text-[#FAF8F0] sm:text-xl">
                Roda da Vida
              </h2>
              <p className="font-mono text-xs text-white/55">
                {dados.roda.dataInicial} a {dados.roda.dataFormal}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {dados.roda.areas.map((a) => {
                const subiu = a.formal > a.inicial;
                const fracaoFinal = Math.min(1, Math.max(0.08, a.formal / 10));
                return (
                  <div
                    key={a.id}
                    className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-white/88">
                        {a.rotulo}
                      </span>
                      <span className="font-mono tabular-nums">
                        <span className="text-white/50">{a.inicial}</span>
                        <span className="mx-1 text-white/35">→</span>
                        <span
                          className={
                            subiu
                              ? "font-semibold text-[#9FC743]"
                              : "font-semibold text-[#FFD633]"
                          }
                        >
                          {a.formal}
                        </span>
                      </span>
                    </div>
                    <div
                      aria-hidden
                      className="h-1 w-full overflow-hidden rounded-full bg-white/10"
                    >
                      <div
                        className={cn(
                          "h-full origin-left rounded-full",
                          subiu ? "bg-[#9FC743]/80" : "bg-[#FFD633]/75",
                        )}
                        style={{ transform: `scaleX(${fracaoFinal})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {(dados.atividade.liza || dados.atividade.destaque) && (
          <section className="space-y-3 border-b border-white/10 pb-9">
            <h2 className="font-sans text-lg font-semibold tracking-tight text-[#FAF8F0] sm:text-xl">
              Um recado da Liza
            </h2>
            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 text-sm leading-relaxed text-white/85">
              {dados.atividade.destaque && (
                <p>
                  <strong className="font-semibold text-[#FAF8F0]">
                    {dados.atividade.destaque.destaque}
                  </strong>{" "}
                  {dados.atividade.destaque.contexto}
                </p>
              )}
              {dados.atividade.liza && (
                <p>
                  <strong className="font-semibold text-[#FAF8F0]">
                    {dados.atividade.liza.chamada}
                  </strong>{" "}
                  {dados.atividade.liza.fala}
                </p>
              )}
            </div>
          </section>
        )}

        <section className="space-y-5 pb-4">
          {lembrancaEscolhida && (
            <div className="space-y-1.5 rounded-2xl border border-[#FFD633]/25 bg-[#FFD633]/[0.07] px-5 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FFD633]">
                O encontro que eu guardo · Encontro {lembrancaEscolhida.numero}
              </p>
              <p className="font-sans text-base font-semibold text-[#FAF8F0] sm:text-lg">
                {lembrancaEscolhida.tema} ({lembrancaEscolhida.dataCurta})
              </p>
            </div>
          )}

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm text-white/75">
                {dados.nome} · {dados.turma}
              </p>
              <p className="font-sans text-xs font-bold italic tracking-wide text-[#FAF8F0]">
                REALIZA<span className="text-[#FFD633]">.</span>
                <span className="text-[#9FC743]">VC</span>
              </p>
            </div>

            <Button
              type="button"
              onClick={onVerCartazes}
              className="h-12 w-full rounded-full bg-[#9FC743] px-6 text-sm font-semibold text-[#0E1916] transition-[background-color,transform] duration-150 hover:bg-[#b1d758] active:scale-[0.98] sm:w-auto sm:min-w-[220px]"
            >
              <span>Escolher meu cartaz</span>
              <ArrowRight size={16} weight="bold" aria-hidden />
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
