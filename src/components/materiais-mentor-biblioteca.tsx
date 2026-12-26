import { formatDiaMes, formatDiaSemana } from "@/lib/ciclo";
import { hrefMaterial, refDoMaterial } from "@/lib/materiais";
import { guiaDoEncontro } from "@/lib/como-conduzir";
import type { Material } from "@/lib/types";
import { buttonVariants } from "@/components/ui/button";
import { Mais } from "@/components/ui/mais";
import { LinkComLeitura } from "@/components/material-leitura";
import { ListaMateriais, type LinhaOpcoes } from "@/components/biblioteca-lista";
import { usoDe } from "@/components/biblioteca-acervo";
import { cn } from "@/lib/utils";

/** O encontro que um jovem da pessoa vai viver agora, pelo passo DELE e não
 *  pela semana da turma. Sem dupla viva, o nome vem null e vale a semana. */
export type ProximoDoJovem = {
  duplaId: string;
  jovem: string | null;
  numero: number;
  titulo?: string;
  /** dia marcado; sem encontro agendado vem null */
  data: string | null;
  materiais: Material[];
};

function quandoCurto(data: string): string {
  const dia = formatDiaSemana(data).replace("-feira", "");
  const dm = formatDiaMes(data).slice(0, 5);
  return dia ? `${dia}, ${dm}` : formatDiaMes(data);
}

function Encontro({
  p,
  principal,
  opcoes,
}: {
  p: ProximoDoJovem;
  principal: boolean;
  opcoes: LinhaOpcoes;
}) {
  const roteiro =
    p.materiais.find((m) => usoDe(m) === "roteiro") ?? p.materiais[0];
  const href = roteiro && hrefMaterial(roteiro);
  const demais = p.materiais.filter((m) => m !== roteiro);
  const conduzir = guiaDoEncontro(p.numero)?.conduzir;
  const ehRoteiro = roteiro && usoDe(roteiro) === "roteiro";
  const lido = roteiro && opcoes.lidos?.has(refDoMaterial(roteiro));
  return (
    <div>
      {roteiro ? (
        <>
          <p
            className={cn(
              "text-balance font-semibold tracking-tight",
              principal ? "text-[1.75rem] leading-tight sm:text-[2rem]" : "text-lg"
            )}
          >
            {roteiro.titulo}
          </p>
          {href && (
            <LinkComLeitura
              materialRef={refDoMaterial(roteiro)}
              href={href}
              externo={!roteiro.path?.startsWith("doc:")}
              className={cn(
                buttonVariants({
                  variant: principal ? "default" : "outline",
                  size: "lg",
                }),
                "mt-3 h-12 w-full sm:w-auto"
              )}
            >
              {ehRoteiro ? "Abrir roteiro" : "Abrir material"}
              {lido && <span className="sr-only">, já lido</span>}
            </LinkComLeitura>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nada publicado para esse encontro.
        </p>
      )}
      {demais.length > 0 && (
        <div className="mt-2">
          <ListaMateriais itens={demais} {...opcoes} />
        </div>
      )}
      {conduzir && (
        <Mais rotulo="Como conduzir" className="border-t border-border/60">
          <p className="max-w-prose text-sm leading-relaxed">{conduzir}</p>
        </Mais>
      )}
    </div>
  );
}

function frase(p: ProximoDoJovem) {
  return p.jovem
    ? `${p.numero}º encontro com ${p.jovem}`
    : `${p.numero}º encontro`;
}

export function MateriaisDaVez({
  proximos,
  ...opcoes
}: LinhaOpcoes & { proximos: ProximoDoJovem[] }) {
  const [primeiro, ...outros] = proximos;
  if (!primeiro) return null;
  return (
    <div className="space-y-2">
      <section aria-labelledby="da-vez" className="max-w-3xl">
        <h2 id="da-vez" className="mb-1 text-sm text-muted-foreground">
          {primeiro.jovem
            ? `Para o ${frase(primeiro)}`
            : `Encontro desta semana: ${frase(primeiro)}`}
          {primeiro.data && ` · ${quandoCurto(primeiro.data)}`}
        </h2>
        <Encontro p={primeiro} principal opcoes={opcoes} />
      </section>
      {outros.map((p) => (
        <Mais
          key={p.duplaId}
          rotulo={`Também: ${frase(p)}`}
          className="max-w-3xl border-t border-border/60"
        >
          <Encontro p={p} principal={false} opcoes={opcoes} />
        </Mais>
      ))}
    </div>
  );
}
