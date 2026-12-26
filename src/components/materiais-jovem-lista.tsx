"use client";

import { LockSimple } from "@phosphor-icons/react";
import { diaMesCurto } from "@/lib/ciclo";
import { materialLiberadoParaJovem } from "@/lib/jornada";
import type { Material } from "@/lib/types";
import { ListaMateriais } from "@/components/biblioteca-lista";
import { ordenaMaterial } from "@/components/biblioteca-acervo";
import { Mais } from "@/components/ui/mais";

const NA_CARA = 5;
const CASA = {
  docBase: "/jovem/materiais/documento",
  rastrear: false,
} as const;

/** Acervo do jovem: uma lista curta. O que passa dela e o que ainda não
 *  liberou ficam recolhidos; a busca do topo alcança tudo o que já abre. */
export function MateriaisLista({
  materiais,
  encCorrente = null,
  datasEnc = null,
}: {
  materiais: Material[];
  /** nº do encontro corrente; null = sem jornada em curso, tudo liberado */
  encCorrente?: number | null;
  /** número do encontro → data oficial da turma, pro "libera em dd/mm" */
  datasEnc?: Map<number, string> | null;
}) {
  const liberados: Material[] = [];
  const trancados: Material[] = [];
  for (const m of [...materiais].sort(ordenaMaterial))
    (materialLiberadoParaJovem(m, encCorrente) ? liberados : trancados).push(m);

  if (materiais.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        Os guias do programa aparecem aqui quando a coordenação publicar.
      </p>
    );

  const resto = liberados.slice(NA_CARA);
  return (
    <div className="border-t border-border/60">
      <ListaMateriais itens={liberados.slice(0, NA_CARA)} {...CASA} />
      {resto.length > 0 && (
        <Mais rotulo="Mais materiais" resumo={resto.length} className="border-t border-border/60">
          <ListaMateriais itens={resto} {...CASA} />
        </Mais>
      )}
      {trancados.length > 0 && (
        <Mais
          rotulo="Mais adiante na jornada"
          resumo={trancados.length}
          className="border-t border-border/60"
        >
          <ul className="divide-y divide-border/60">
            {trancados.map((m) => {
              const data = diaMesCurto(datasEnc?.get(m.encontro_num!));
              return (
                <li key={m.id} className="flex items-center gap-3 py-2 text-muted-foreground">
                  <LockSimple size={20} aria-hidden className="shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm">{m.titulo}</span>
                    <span className="block text-xs">
                      Libera no encontro {m.encontro_num}
                      {data ? ` (${data})` : ""}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </Mais>
      )}
    </div>
  );
}
