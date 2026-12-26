"use client";

import { useState, useTransition, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { CircleNotch, Plus, X } from "@phosphor-icons/react";
import {
  adicionarExcecao,
  removerExcecao,
} from "@/lib/actions-especialista";
import { toDateStr } from "@/lib/ciclo";
import { cn } from "@/lib/utils";
import { resumoExcecao } from "@/lib/horarios-especialista";
import { useFadeX } from "@/lib/use-fade-x";
import type { ExcecaoEspecialista, GradeJanela } from "@/lib/types";
import { EspecialistaGradeSemanal } from "@/components/especialista-grade-semanal";
import { Grupo } from "@/app/(app)/perfil/perfil-form";
import { DicaLiza } from "@/components/guia-liza";
import { Button } from "@/components/ui/button";
import { FaixaHorario } from "@/components/roda-horario";

/** Janela da faixa de datas das exceções: as próximas 8 semanas. */
const DIAS_FAIXA_DATAS = 56;
const DOW_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Faixa horizontal de dias (deslizar no toque, setas no teclado) — um
 *  radiogroup: um tab stop, ←/→ movem e escolhem. */
function FaixaDatas({
  inicio,
  valor,
  onChange,
  disabled,
}: {
  /** "YYYY-MM-DD" de hoje. */
  inicio: string;
  valor: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
}) {
  const { ref, el, maskStyle } = useFadeX<HTMLDivElement>();
  const base = new Date(`${inicio}T12:00:00`);
  const dias = Array.from({ length: DIAS_FAIXA_DATAS }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    return {
      iso: toDateStr(d),
      dow: DOW_CURTO[d.getDay()]!,
      dia: d.getDate(),
      mes: MES_CURTO[d.getMonth()]!,
      // o mês aparece no 1º chip e na virada — o resto lê só o dia
      comMes: i === 0 || d.getDate() === 1,
    };
  });
  const iSel = dias.findIndex((d) => d.iso === valor);

  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    const passo = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[
      e.key
    ];
    if (passo == null) return;
    e.preventDefault();
    const alvo = Math.min(dias.length - 1, Math.max(0, (iSel < 0 ? 0 : iSel) + passo));
    onChange(dias[alvo]!.iso);
    const btn = el?.querySelectorAll<HTMLButtonElement>("[role=radio]")[alvo];
    btn?.focus();
    btn?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label="Data"
      onKeyDown={aoTeclar}
      style={maskStyle}
      className="-mx-1 flex snap-x snap-proximity gap-1.5 overflow-x-auto overscroll-x-contain scroll-px-1 px-1 pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {dias.map((d, i) => {
        const sel = d.iso === valor;
        return (
          <button
            key={d.iso}
            type="button"
            role="radio"
            aria-checked={sel}
            aria-label={`${d.dow}, ${d.dia} de ${d.mes}`}
            tabIndex={sel || (iSel < 0 && i === 0) ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(d.iso)}
            className={cn(
              "flex w-12 shrink-0 snap-start flex-col items-center rounded-xl border py-1.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              sel
                ? "border-transparent bg-primary text-primary-foreground"
                : "border-border bg-card hover:bg-muted"
            )}
          >
            <span className={cn("text-[11px]", !sel && "text-muted-foreground")}>
              {d.dow}
            </span>
            <span className="text-base font-semibold leading-tight tabular-nums">
              {d.dia}
            </span>
            <span className={cn("h-3.5 text-[10px] leading-none", !sel && "text-muted-foreground")}>
              {d.comMes ? d.mes : ""}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const DE_PADRAO = "18:00";
const ATE_PADRAO = "20:00";

/** Editor "Quando você pode atender" do /perfil (REALIZA-207): as faixas
 *  fixas da semana e as exceções datadas em frases — a grade de horas ficou
 *  na /agenda como leitura visual; o cadastro que alimenta os horários que
 *  o jovem escolhe é daqui. As actions revalidam /agenda; o refresh do
 *  router é o que repuxa a grade e as exceções do próprio perfil. */
export function EspecialistaHorarios({
  grade,
  excecoes,
}: {
  grade: GradeJanela[];
  excecoes: ExcecaoEspecialista[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  // exceção datada — bloqueio é o caso comum, já vem marcado
  const [tipo, setTipo] = useState<"bloqueio" | "extra">("bloqueio");
  const [data, setData] = useState("");
  const [deExc, setDeExc] = useState(DE_PADRAO);
  const [ateExc, setAteExc] = useState(ATE_PADRAO);
  const [erroExc, setErroExc] = useState<string | null>(null);
  // recolhido: duas rodas de horário abertas confundem qual adiciona o quê
  const [abrirExc, setAbrirExc] = useState(false);

  // "hoje" no fuso do programa — piso do date e da validação de exceção
  const hoje = toDateStr(new Date());

  function submitExcecao(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data) {
      setErroExc("Escolha a data.");
      return;
    }
    if (data < hoje) {
      setErroExc("Escolha uma data de hoje em diante.");
      return;
    }
    if (ateExc <= deExc) {
      setErroExc("O fim precisa ser depois do início.");
      return;
    }
    setErroExc(null);
    const fd = new FormData();
    fd.set("data", data);
    fd.set("tipo", tipo);
    fd.set("hora_inicio", deExc);
    fd.set("hora_fim", ateExc);
    start(async () => {
      try {
        const res = await adicionarExcecao(fd);
        if ("error" in res) {
          toast.error(res.error);
          return;
        }
        toast.success(
          tipo === "bloqueio"
            ? "Bloqueio adicionado."
            : "Horário extra adicionado."
        );
        // tipo e horário ficam — quem cadastra exceções costuma mandar
        // várias parecidas
        setData("");
        setAbrirExc(false);
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  function removerData(x: ExcecaoEspecialista) {
    start(async () => {
      try {
        const res = await removerExcecao(x.id);
        if ("error" in res) {
          toast.error(res.error);
          return;
        }
        toast.success(
          x.tipo === "bloqueio" ? "Bloqueio removido." : "Horário extra removido."
        );
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  return (
    <Grupo
      id="horarios"
      titulo="Quando você pode atender"
      resumo={
        grade.length === 0
          ? "Nenhum horário ainda"
          : `${grade.length} ${grade.length === 1 ? "horário" : "horários"} por semana`
      }
    >
      <p className="text-xs text-muted-foreground">
        Os jovens só marcam sessão nos horários que estão aqui.
      </p>

      <div className="mt-5 space-y-6">
        <DicaLiza guia="horarios" fatos={{ horariosAbertos: grade.length }} />
        <EspecialistaGradeSemanal
          key={grade.map((j) => `${j.id}:${j.hora_inicio}:${j.hora_fim}`).join("|")}
          grade={grade}
        />

        {/* ---------- exceções datadas ---------- */}
        <section>
          <h3 className="text-sm font-semibold">
            Só em um dia específico
          </h3>
          {excecoes.length > 0 && (
            <ul className="mt-1 divide-y divide-border/60">
              {excecoes.map((x) => {
                const texto = resumoExcecao(x);
                return (
                  <li
                    key={x.id}
                    className="flex items-center justify-between gap-3 py-1.5"
                  >
                    <span className="min-w-0 text-sm">{texto}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => removerData(x)}
                      aria-label={`Remover exceção: ${texto}`}
                      className="-my-1.5 -mr-1.5 text-muted-foreground hover:text-foreground"
                    >
                      <X aria-hidden />
                      Remover
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {!abrirExc ? (
            <Button
              type="button"
              variant="outline"
              className="mt-2"
              onClick={() => setAbrirExc(true)}
            >
              <Plus aria-hidden />
              Mudar um dia específico
            </Button>
          ) : (
          <form onSubmit={submitExcecao} className="mt-4 space-y-3">
            {/* segmentado — radios nativos com a barra conectada do app:
                um tab stop, setas movem (mesmo padrão dos instrumentos) */}
            <div
              role="radiogroup"
              aria-label="Tipo de exceção"
              className="grid grid-cols-2 gap-1 rounded-[0.875rem] bg-muted p-1 shadow-[var(--trilho)] sm:w-72"
            >
              {(
                [
                  ["bloqueio", "Não posso"],
                  ["extra", "Posso a mais"],
                ] as const
              ).map(([v, l]) => (
                <label
                  key={v}
                  className="flex h-11 cursor-pointer items-center justify-center rounded-lg px-1 text-sm font-medium text-muted-foreground transition-colors select-none has-checked:bg-primary has-checked:text-primary-foreground has-checked:shadow-[var(--tecla-pilula)] has-focus-visible:ring-3 has-focus-visible:ring-ring/50 md:h-10"
                >
                  <input
                    type="radio"
                    name="horarios-tipo"
                    value={v}
                    checked={tipo === v}
                    onChange={() => setTipo(v)}
                    className="sr-only"
                    aria-label={`Tipo de exceção: ${l}`}
                  />
                  {l}
                </label>
              ))}
            </div>
            <FaixaDatas
              inicio={hoje}
              valor={data}
              onChange={setData}
              disabled={pending}
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <FaixaHorario
                de={deExc}
                ate={ateExc}
                onDe={setDeExc}
                onAte={setAteExc}
                disabled={pending}
              />
              <Button type="submit" variant="outline" disabled={pending}>
                {pending ? (
                  <CircleNotch className="animate-spin" aria-hidden />
                ) : (
                  <Plus aria-hidden />
                )}
                {tipo === "bloqueio" ? "Adicionar bloqueio" : "Adicionar horário extra"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setAbrirExc(false)}>
                Cancelar
              </Button>
            </div>
            {erroExc && (
              <p role="alert" className="text-sm text-destructive">
                {erroExc}
              </p>
            )}
          </form>
          )}
        </section>
      </div>
    </Grupo>
  );
}
