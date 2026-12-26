import { dataCurta } from "@/lib/calendario/datas";
import type { CicloEvento } from "@/lib/types";

/** As etapas de preparação; as sem data (feitas pela ONG) só existem aqui. */
export function Etapas({
  etapas,
  turmaDe,
}: {
  etapas: CicloEvento[];
  /** Só com mais de uma turma: sem o nome, a mesma etapa parece repetida. */
  turmaDe?: (e: CicloEvento) => string | undefined;
}) {
  return (
    <ul className="divide-y divide-border/60">
      {etapas.map((e) => (
        <li key={e.id} className="py-2 text-sm">
          <p>{e.titulo}</p>
          <p className="text-xs text-muted-foreground">
            {e.status === "concluida" ? "Concluída" : "Pendente"}
            {e.data ? ` · ${dataCurta(e.data)}` : ""}
            {e.data && e.data_fim ? ` a ${dataCurta(e.data_fim)}` : ""}
            {turmaDe?.(e) ? ` · ${turmaDe(e)}` : ""}
          </p>
          {e.observacao && <p className="text-xs break-words text-muted-foreground">{e.observacao}</p>}
        </li>
      ))}
    </ul>
  );
}
