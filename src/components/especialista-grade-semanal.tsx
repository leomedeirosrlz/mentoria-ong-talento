"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { marcarAcaoFeita } from "@/components/guia-liza";
import { CircleNotch, Plus, X } from "@phosphor-icons/react";
import { adicionarJanela, removerJanela } from "@/lib/actions-especialista";
import { DIAS_SEMANA, DIAS_SEMANA_LABELS } from "@/lib/ciclo";
import { diaPlural, faixa } from "@/lib/horarios-especialista";
import { cn } from "@/lib/utils";
import type { GradeJanela } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { FaixaHorario } from "@/components/roda-horario";

/** Dias da semana como botões: o valor é o dow do Postgres (0=domingo …
 *  6=sábado) mas a ordem de leitura é a brasileira, segunda primeiro. */
const DIAS_OPCOES = DIAS_SEMANA.map((d, i) => ({
  dow: (i + 1) % 7,
  curto: d === "sab" ? "sáb" : d,
  longo: DIAS_SEMANA_LABELS[d],
}));

/** "18:00" → "18h", "18:30" → "18h30". */
const horaCurta = (h: string) => h.replace(":00", "h").replace(":", "h");

const DE_PADRAO = "18:00";
const ATE_PADRAO = "20:00";

type ActionResult = { ok?: true; error?: string; janela?: GradeJanela };
type AdicionarAction = (fd: FormData) => Promise<ActionResult>;
type RemoverAction = (id: string) => Promise<ActionResult>;

/** Editor recorrente "Toda semana" da agenda de especialista. É o mesmo
 *  bloco usado no perfil e no primeiro acesso: a lista mostra o que já foi
 *  aberto e o form adiciona uma faixa por dia escolhido. */
export function EspecialistaGradeSemanal({
  grade,
  adicionar = adicionarJanela,
  remover = removerJanela,
  onChange,
  onSelecaoChange,
}: {
  grade: GradeJanela[];
  adicionar?: AdicionarAction;
  remover?: RemoverAction;
  onChange?: (grade: GradeJanela[]) => void;
  /** quantos dias estão marcados sem terem sido adicionados */
  onSelecaoChange?: (n: number) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [janelas, setJanelas] = useState(grade);
  const [dias, setDias] = useState<number[]>([]);
  const [deFaixa, setDeFaixa] = useState(DE_PADRAO);
  const [ateFaixa, setAteFaixa] = useState(ATE_PADRAO);
  const [erroFaixa, setErroFaixa] = useState<string | null>(null);


  const ordenadas = [...janelas].sort(
    (a, b) =>
      ((a.dia_semana + 6) % 7) - ((b.dia_semana + 6) % 7) ||
      a.hora_inicio.localeCompare(b.hora_inicio)
  );

  function submitFaixa(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (dias.length === 0) {
      setErroFaixa("Escolha ao menos um dia.");
      return;
    }
    if (ateFaixa <= deFaixa) {
      setErroFaixa("O fim precisa ser depois do início.");
      return;
    }
    setErroFaixa(null);
    start(async () => {
      try {
        const novas: GradeJanela[] = [];
        for (const dow of dias) {
          const fd = new FormData();
          fd.set("dia_semana", String(dow));
          fd.set("hora_inicio", deFaixa);
          fd.set("hora_fim", ateFaixa);
          const res = await adicionar(fd);
          if ("error" in res && res.error) {
            if (novas.length) {
              setJanelas((atual) => {
                const proxima = [...atual, ...novas];
                onChange?.(proxima);
                return proxima;
              });
              // o refresh remonta a grade sem dias marcados: o host precisa saber
              setDias([]);
              onSelecaoChange?.(0);
            }
            toast.error(res.error);
            router.refresh();
            return;
          }
          if (res.janela) novas.push(res.janela);
        }
        if (novas.length) {
          setJanelas((atual) => {
            const proxima = [...atual, ...novas];
            onChange?.(proxima);
            return proxima;
          });
        }
        marcarAcaoFeita("horarios");
        toast.success(dias.length > 1 ? "Horários adicionados." : "Horário adicionado.");
        setDias([]);
        onSelecaoChange?.(0);
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  function removerFaixa(j: GradeJanela) {
    start(async () => {
      try {
        const res = await remover(j.id);
        if ("error" in res && res.error) {
          toast.error(res.error);
          return;
        }
        setJanelas((atual) => {
          const proxima = atual.filter((x) => x.id !== j.id);
          onChange?.(proxima);
          return proxima;
        });
        toast.success("Horário removido.");
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  function alternarDia(dow: number) {
    const proxima = dias.includes(dow)
      ? dias.filter((x) => x !== dow)
      : [...dias, dow];
    setDias(proxima);
    onSelecaoChange?.(proxima.length);
    setErroFaixa(null);
  }

  const horas = `${horaCurta(deFaixa)} às ${horaCurta(ateFaixa)}`;
  const rotuloAdicionar =
    dias.length === 0
      ? "Adicionar horário"
      : dias.length === 1
        ? `Adicionar ${DIAS_OPCOES.find((d) => d.dow === dias[0])!.longo.toLowerCase()}, ${horas}`
        : `Adicionar ${dias.length} dias, ${horas}`;

  return (
    <section aria-label="Toda semana">
      <h3 className="text-sm font-semibold">
        Toda semana
      </h3>
      {ordenadas.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Nenhum horário ainda. Adicione o primeiro.
        </p>
      ) : (
        <ul className="mt-1 divide-y divide-border/60">
          {ordenadas.map((j) => {
            const texto = `${diaPlural(j.dia_semana)} ${faixa(j.hora_inicio, j.hora_fim)}`;
            return (
              <li key={j.id} className="flex items-center justify-between gap-3 py-1.5">
                <span className="min-w-0 text-sm">{texto}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => removerFaixa(j)}
                  aria-label={`Remover ${texto.charAt(0).toLowerCase()}${texto.slice(1)}`}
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
      <form onSubmit={submitFaixa} className="mt-4 space-y-3">
        <p className="text-sm font-medium">1. Toque nos dias</p>
        <div role="group" aria-label="Dias da semana" className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap">
          {DIAS_OPCOES.map((d) => {
            const on = dias.includes(d.dow);
            return (
              <button
                key={d.dow}
                type="button"
                aria-pressed={on}
                aria-label={d.longo}
                disabled={pending}
                onClick={() => alternarDia(d.dow)}
                className={cn(
                  "h-11 min-w-12 rounded-xl border px-2 text-sm font-medium capitalize transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9",
                  on
                    ? "border-transparent bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {d.curto}
              </button>
            );
          })}
        </div>
        <p className="pt-1 text-sm font-medium">2. Escolha o horário</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <FaixaHorario
            de={deFaixa}
            ate={ateFaixa}
            onDe={setDeFaixa}
            onAte={setAteFaixa}
            disabled={pending}
          />
          <Button
            type="submit"
            variant={dias.length > 0 ? "default" : "outline"}
            disabled={pending}
          >
            {pending ? <CircleNotch className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
            {rotuloAdicionar}
          </Button>
        </div>
        {erroFaixa && (
          <p role="alert" className="text-sm text-destructive">
            {erroFaixa}
          </p>
        )}
      </form>
    </section>
  );
}
