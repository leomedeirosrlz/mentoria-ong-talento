"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useState } from "react";
import { BarraSegmentada } from "@/components/viz";
import {
  cobertosDaDupla,
  duplasSemEncontroDoNumero,
  numerosRegularizadosDaDupla,
  resumoSemanaDe,
} from "@/lib/ciclo";
import { estadoDoEncontro } from "@/lib/estado-encontro";
import { dataCurta } from "@/lib/calendario/datas";
import { turmaLonga } from "@/lib/turma";
import { cn } from "@/lib/utils";
import type { CicloEvento, Cronograma, Dupla, Encontro } from "@/lib/types";

/** Cobertura de cada encontro oficial, uma turma por vez: o 5º de uma turma
 *  não é o 5º da outra. */
export function Ciclo({
  eventos,
  cronogramas,
  duplas,
  hoje,
  agoraMs,
  abrirSemana,
}: {
  eventos: CicloEvento[];
  cronogramas: Cronograma[];
  duplas: Dupla[];
  hoje: string;
  agoraMs: number;
  abrirSemana: (dia: string) => void;
}) {
  const [turma, setTurma] = useState(cronogramas[0]?.id ?? null);
  const oficiais = eventos
    .filter((e) => e.tipo === "encontro" && e.numero != null && (turma == null || e.cronograma_id === turma))
    .sort((a, b) => a.ordem - b.ordem);
  const daTurma = duplas.filter(
    (d) =>
      d.status === "ativa" &&
      d.trilha !== "especialista" &&
      (turma == null || d.cronograma_id === turma)
  );

  function contar(e: CicloEvento) {
    const c = { registro: 0, falta: 0, marcado: 0, regularizado: 0, nao: 0 };
    let linhas = 0;
    for (const d of daTurma) {
      const cobertos = cobertosDaDupla(d.encontros);
      for (const x of d.encontros.filter((x: Encontro) => x.numero === e.numero)) {
        linhas++;
        const estado = estadoDoEncontro(x, agoraMs, cobertos);
        if (estado === "registrado") c.registro++;
        else if (estado === "pendente") c.falta++;
        else if (estado === "agendado") c.marcado++;
        else if (estado === "regularizado") c.regularizado++;
        else c.nao++;
      }
    }
    const total = resumoSemanaDe(duplas, e)?.total ?? 0;
    const regSemEncontro = duplasSemEncontroDoNumero(duplas, e).filter((d) =>
      numerosRegularizadosDaDupla(d).has(e.numero!)
    ).length;
    c.regularizado += Math.min(regSemEncontro, Math.max(0, total - linhas));
    const semData = Math.max(0, total - linhas - regSemEncontro);
    return { ...c, total, semData };
  }

  const linhas = oficiais.map((e) => ({ e, c: contar(e), passou: e.data != null && e.data <= hoje }));
  const soma = linhas
    .filter((l) => l.passou)
    .reduce(
      (a, { c }) => ({
        registro: a.registro + c.registro,
        falta: a.falta + c.falta,
        marcado: a.marcado + c.marcado,
        regularizado: a.regularizado + c.regularizado,
        nao: a.nao + c.nao,
        total: a.total + c.total,
        semData: a.semData + c.semData,
      }),
      { registro: 0, falta: 0, marcado: 0, regularizado: 0, nao: 0, total: 0, semData: 0 }
    );
  const fatias = (c: typeof soma) => [
    { valor: c.registro, rotulo: "com registro", cls: "bg-[var(--ok)]" },
    { valor: c.falta, rotulo: "sem registro", cls: "bg-[var(--warn)]" },
    { valor: c.marcado, rotulo: c.marcado === 1 ? "marcado" : "marcados", cls: "bg-muted-foreground/40" },
    { valor: c.regularizado, rotulo: c.regularizado === 1 ? "regularizado por resumo" : "regularizados por resumo", cls: "bg-muted-foreground/20" },
    { valor: c.nao, rotulo: c.nao === 1 ? "não aconteceu" : "não aconteceram", cls: "bg-muted-foreground/60" },
    { valor: c.semData, rotulo: "sem data" },
  ];

  return (
    <div className="space-y-4">
      {cronogramas.length > 1 && (
        <Select
          value={turma ?? ""}
          onValueChange={(v) => setTurma(String(v))}
          items={Object.fromEntries(cronogramas.map((c) => [c.id, `${turmaLonga(c.turma)} · ${c.nome}`]))}
        >
          <SelectTrigger aria-label="Turma">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {cronogramas.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {turmaLonga(c.turma)} · {c.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <div>
        <p className="text-sm">
          <span className="font-semibold tabular-nums">
            {soma.registro} de {soma.total}
          </span>{" "}
          encontros oficiais com registro até hoje
        </p>
        {soma.total > 0 && (
          <BarraSegmentada altura="md" denominador={soma.total} legenda segmentos={fatias(soma)} className="mt-2" />
        )}
      </div>
      <ul aria-label="Timeline dos encontros do ciclo" role="region" className="divide-y divide-border/60">
        {linhas.map(({ e, c, passou }) => {
          const feitos = passou ? c.registro : c.marcado + c.registro;
          return (
            <li key={e.id}>
              <button
                type="button"
                disabled={e.data == null}
                onClick={() => e.data && abrirSemana(e.data)}
                className={cn(
                  "flex min-h-11 w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left text-sm",
                  "hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                )}
              >
                <span className="w-24 shrink-0 text-xs text-muted-foreground">{e.data ? dataCurta(e.data) : "sem data"}</span>
                <span className="min-w-0 flex-1 basis-48">
                  {e.numero}º encontro · {e.titulo}
                </span>
                <span className="w-32 shrink-0" aria-hidden>
                  <BarraSegmentada altura="sm" denominador={c.total} segmentos={fatias(c)} />
                </span>
                <span className="w-32 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  {feitos} de {c.total} {passou ? "registraram" : "marcaram"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
