import { DuplaWaAcao } from "@/components/dupla-wa-acao";
import { lembreteBloqueadoAte } from "@/lib/ciclo";
import { autoria } from "@/lib/whatsapp-msgs";
import { ESTACAO_CHAVES, ESTACOES, type EstacaoChave } from "@/lib/jornada";
import type { Interacao } from "@/lib/interacoes";

/** O nome do que falta, para frase corrida. */
export function nomesPendentes(chaves: ReadonlySet<EstacaoChave>): string[] {
  return ESTACAO_CHAVES.filter((c) => chaves.has(c)).map((c) =>
    c === "avaliacao_encontro" ? "avaliação do encontro" : ESTACOES[c].titulo
  );
}

/** Lembrete direto ao jovem. O limite de 48h é por dupla, então a mensagem
 *  leva tudo o que falta, mesmo pedida de dentro de um instrumento só. */
export function LembrarJovem({
  duplaId,
  jovemNome,
  telefone,
  pendentes,
  nudge,
  meuNome,
}: {
  duplaId: string;
  jovemNome: string;
  telefone: string | null;
  pendentes: string[];
  nudge: Interacao | null | undefined;
  meuNome: string;
}) {
  const primeiro = jovemNome.split(" ")[0];
  const lista =
    pendentes.length === 1
      ? pendentes[0]
      : `${pendentes.slice(0, -1).join(", ")} e ${pendentes.at(-1)}`;
  const eu = meuNome.split(" ")[0];
  const um = pendentes.length === 1;
  return (
    <DuplaWaAcao
      rotuloSempre
      duplaId={duplaId}
      destNome={jovemNome}
      telefone={telefone}
      mensagem={`Oi ${primeiro}, tudo bem? ${autoria(eu || undefined)}. ${
        um ? "Uma atividade" : "Algumas atividades"
      } da sua jornada ${um ? "está" : "estão"} esperando por você: ${lista}. É só abrir Materiais no app.`}
      nudge={{
        destino: "mentorado",
        titulo: "Sua jornada tem atividade esperando",
        href: "/jovem/materiais",
        bloqueadoAte: lembreteBloqueadoAte(
          nudge?.tipo === "nudge" ? nudge : null
        ),
      }}
    />
  );
}
