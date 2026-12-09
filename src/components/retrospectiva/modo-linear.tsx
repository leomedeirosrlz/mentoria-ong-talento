"use client";

import Link from "next/link";
import { ArrowLeft, Check, X } from "@phosphor-icons/react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EncontrosDoAssunto } from "./explorar-assuntos";
import { medidaDeTempo, type EncontroStory, type DadosStories } from "@/lib/retrospectiva-stories";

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

  return (
    <div
      role="region"
      aria-label="Modo leitura da retrospectiva"
      className="relative z-30 flex h-full w-full flex-col overflow-y-auto bg-[#0E2225] px-6 pb-8 pt-[max(1.25rem,env(safe-area-inset-top))] text-[#FAF8F0] sm:px-8"
    >
      <header className="flex items-center justify-between gap-3 border-b border-white/12 pb-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/55">
            Modo leitura
          </p>
          <p className="mt-1 font-sans text-base font-semibold text-[#FAF8F0]">
            {dados.comecando
              ? "Meu primeiro encontro no Realiza"
              : "Minha jornada no Realiza"}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onVoltarStories}
            className="text-xs text-white/80 hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft size={14} weight="bold" aria-hidden />
            <span>Stories</span>
          </Button>
          <Link
            href={sairPara}
            aria-label="Fechar"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
              "text-white/75 hover:bg-white/10 hover:text-white",
            )}
          >
            <X size={16} weight="bold" aria-hidden />
          </Link>
        </div>
      </header>

      <div className="mt-6 space-y-6">
        {primeiro && (
          <section className="space-y-1.5 border-b border-white/10 pb-6">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#9FC743]">
              A primeira conversa
            </p>
            {dados.inicioTurma && <p className="text-sm text-white/80">Início da turma em {new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(dados.inicioTurma + "T12:00:00Z"))}.</p>}
            <h1 className="font-sans text-2xl font-semibold tracking-tight text-[#FAF8F0]">
              {primeiro.dataCurta}
            </h1>
            <p className="text-sm text-white/80">
              Encontro {primeiro.numero} · {primeiro.tema}
            </p>
          </section>
        )}

        {!dados.comecando && (
          <section className="grid grid-cols-2 gap-4 border-b border-white/10 pb-6">
            <div>
              <p className="font-mono text-4xl font-bold tabular-nums text-[#FFD633]">
                {dados.encontrosRealizados}
              </p>
              <p className="mt-1 text-sm text-white/80">encontros</p>
            </div>
            {tempo && <div>
              <p className="font-mono text-4xl font-bold tabular-nums text-[#9FC743]">
                {tempo.valor}
              </p>
              <p className="mt-1 text-sm text-white/80">{tempo.legenda}</p>
            </div>}
          </section>
        )}

        {!dados.comecando && dados.conversas.assuntos.length > 0 && (
          <section className="space-y-2 border-b border-white/10 pb-6">
            <h2 className="text-xl">Os assuntos da dupla</h2>
            {dados.conversas.assuntos.map(a => (
              <details key={a.id}>
                <summary className="min-h-11 cursor-pointer py-2">{a.tema} · {a.encontros} {a.encontros === 1 ? "encontro" : "encontros"}</summary>
                <EncontrosDoAssunto assunto={a} encontros={dados.encontros} />
              </details>
            ))}
            {dados.conversas.persona && <p><strong>{dados.conversas.persona.nome}.</strong> {dados.conversas.persona.frase}</p>}
          </section>
        )}
        {dados.combinados.length > 0 && (
          <section className="space-y-3 border-b border-white/10 pb-6">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#9FC743]">
              Combinados ({feitos.length} feitos · {emAberto.length} em aberto)
            </p>
            <ul className="space-y-2">
              {dados.combinados.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/15 px-3.5 py-2.5 text-sm"
                >
                  <span>{item.titulo}</span>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px]",
                      item.status === "feito"
                        ? "bg-[#9FC743]/20 text-[#9FC743]"
                        : "bg-white/10 text-white/70",
                    )}
                  >
                    {item.status === "feito" && <Check size={12} weight="bold" aria-hidden />}
                    {item.status === "feito" ? "feito" : "em aberto"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {dados.roda && (
          <section className="space-y-3 border-b border-white/10 pb-6">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#9FC743]">
              Roda da Vida ({dados.roda.dataInicial} a {dados.roda.dataFormal})
            </p>
            <div className="grid grid-cols-2 gap-2">
              {dados.roda.areas.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-lg border border-white/10 bg-black/15 px-3 py-2 text-xs"
                >
                  <span className="text-white/85">{a.rotulo}</span>
                  <span className="font-mono tabular-nums text-[#FFD633]">
                    {a.inicial} → {a.formal}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {(dados.atividade.liza || dados.atividade.destaque) && <section className="space-y-2 border-b border-white/10 pb-6">
          <h2 className="text-xl">Um recado da Liza</h2>
          {dados.atividade.destaque && <p>{dados.atividade.destaque.destaque} {dados.atividade.destaque.contexto}</p>}
          {dados.atividade.liza && <p>{dados.atividade.liza.chamada} {dados.atividade.liza.fala}</p>}
        </section>}
        <section className="space-y-3 pb-2">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#FFD633]">
            {lembrancaEscolhida
              ? `O encontro que eu guardo · Encontro ${lembrancaEscolhida.numero}`
              : dados.periodo}
          </p>
          {lembrancaEscolhida && (
            <p className="font-sans text-lg font-semibold text-[#FAF8F0]">
              {lembrancaEscolhida.tema} ({lembrancaEscolhida.dataCurta})
            </p>
          )}
          <p className="text-sm text-white/75">
            {dados.nome} · {dados.turma}
          </p>
          <p className="font-sans text-sm font-bold italic text-[#FAF8F0]">
            REALIZA<span className="text-[#FFD633]">.</span>
            <span className="text-[#9FC743]">VC</span>
          </p>

          <Button
            type="button"
            onClick={onVerCartazes}
            className="mt-2 h-11 w-full rounded-full bg-[#9FC743] text-sm font-semibold text-[#141916] hover:bg-[#9FC743]/90"
          >
            Escolher meu cartaz
          </Button>
        </section>
      </div>
    </div>
  );
}
