import Link from "next/link";
import type { FunilMentores, PessoaFunil } from "@/lib/adocao-funil";

const CARD = "rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5";

export function SecaoFunil({ funil }: { funil: FunilMentores }) {
  if (funil.total === 0) return null;
  const etapas = [
    {
      titulo: "Concluíram o primeiro acesso",
      n: funil.entraram,
      parou: funil.semEntrar,
      rotulo: "Ainda não concluíram",
      fazer: "Mande o convite de novo ou ajude no primeiro acesso.",
    },
    {
      titulo: "Têm encontro marcado",
      n: funil.marcaram,
      parou: funil.semEncontro,
      rotulo: "Entraram e não têm encontro marcado",
      fazer: "Ajude a combinar o primeiro dia com o jovem.",
    },
    {
      titulo: "Registraram um encontro",
      n: funil.registraram,
      parou: funil.semRegistro,
      rotulo: "Têm encontro e ainda não registraram",
      fazer:
        "Se o encontro já aconteceu, mostre onde contar como foi. Se ainda vai acontecer, é só aguardar.",
    },
  ];

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold">
          As pessoas estão conseguindo?
        </h2>
        <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
          Do primeiro acesso ao primeiro registro, entre {funil.total}{" "}
          {funil.total === 1
            ? "mentor com dupla em andamento"
            : "mentores com dupla em andamento"}
          . Quem ainda não tem dupla e os especialistas ficam de fora.
        </p>
      </div>
      <ol className={`${CARD} space-y-4`}>
        {etapas.map((e) => (
          <li key={e.titulo}>
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="font-medium">{e.titulo}</span>
              <span className="tabular-nums text-muted-foreground">
                <b className="text-base font-semibold text-foreground">{e.n}</b>{" "}
                de {funil.total}
              </span>
            </p>
            {/* o número ao lado é o dado; a barra só ajuda a comparar */}
            <div aria-hidden className="mt-1.5 h-2 rounded-sm bg-muted">
              <div
                className="h-full rounded-sm bg-[var(--brand-lime)]"
                style={{ width: `${(e.n / funil.total) * 100}%` }}
              />
            </div>
            {e.parou.length > 0 && <Parados {...e} pessoas={e.parou} />}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Parados({
  rotulo,
  fazer,
  pessoas,
}: {
  rotulo: string;
  fazer: string;
  pessoas: PessoaFunil[];
}) {
  return (
    <details className="mt-1">
      <summary className="flex min-h-11 cursor-pointer items-center rounded-lg text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {rotulo}: {pessoas.length}
      </summary>
      <p className="text-xs text-muted-foreground">{fazer}</p>
      <ul className="mt-1 grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
        {pessoas.map((p) => (
          <li key={p.id}>
            <Link
              href={`/duplas/${p.duplaId}`}
              className="flex min-h-11 items-center text-sm underline underline-offset-2"
            >
              {p.nome}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
