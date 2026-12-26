import { resumoGuias, type ResumoGuia } from "@/lib/adocao-guia";
import type { CruAdocao } from "@/lib/relatorios/adocao";

const CARD = "rounded-xl bg-card p-4 shadow-[var(--shadow-border)]";

const pessoas = (n: number) => (n === 1 ? "1 pessoa" : `${n} pessoas`);

/** Sempre contagem, nunca porcentagem: com pouca gente ela engana. */
export function SecaoGuia({
  cru,
  contexto,
}: {
  cru: CruAdocao;
  /** "nos últimos 30 dias · só Mentor DPP" */
  contexto: string;
}) {
  const guias = resumoGuias(cru.eventos);
  const comUso = guias.filter((g) => g.abriram > 0);
  const semUso = guias.filter((g) => g.abriram === 0);

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold">
          O guia da Liza está ajudando?
        </h2>
        <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
          Quem viu cada explicação da Liza e quem foi até o fim, {contexto}. Se
          muita gente para no mesmo ponto, vale rever aquele texto ou aquela
          tela.
        </p>
      </div>
      {comUso.length === 0 ? (
        <div className={CARD}>
          <p className="text-sm font-medium">Ninguém viu o guia neste período</p>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Os números aparecem quando alguém vê uma explicação da Liza: ela
            abre sozinha para quem está começando, ou quando a pessoa pede na
            Ajuda.
          </p>
        </div>
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {comUso.map((g) => (
              <li key={g.guia} className={CARD}>
                <CartaoGuia g={g} />
              </li>
            ))}
          </ul>
          {semUso.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Ninguém viu ainda: {semUso.map((g) => g.rotulo).join(", ")}.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            A mesma pessoa pode aparecer em &quot;abriu sozinho&quot; e em
            &quot;pediu para ver&quot;.
            {cru.truncado &&
              " Há eventos demais no período: os mais antigos ficaram de fora."}
          </p>
        </>
      )}
    </section>
  );
}

function CartaoGuia({ g }: { g: ResumoGuia }) {
  return (
    <>
      <h3 className="text-sm font-semibold">{g.rotulo}</h3>
      <p className="mt-2 text-sm">
        <b className="text-base font-semibold tabular-nums">{g.terminaram}</b> de{" "}
        {pessoas(g.abriram)} {g.terminaram === 1 ? "foi" : "foram"} até o fim
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Abriu sozinho: {pessoas(g.sozinho)} · Pediu para ver:{" "}
        {pessoas(g.pedido)}
      </p>
      {g.saida.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Onde mais gente parou:{" "}
          {g.saida.map((s, i) => (
            <span key={s.passo}>
              {i > 0 && "; "}
              <span className="font-medium text-foreground">{s.rotulo}</span> (
              {pessoas(s.pessoas)})
            </span>
          ))}
        </p>
      )}
    </>
  );
}
