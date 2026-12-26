/** Contagem por categoria: uma cor só, número direto na linha. O título diz a
 *  conclusão, não o nome do gráfico. */
export function Barras({
  titulo,
  itens,
}: {
  titulo: string;
  itens: { rotulo: string; n: number }[];
}) {
  const maior = Math.max(1, ...itens.map((i) => i.n));
  return (
    <div className="rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5">
      <h2 className="text-lg font-semibold tracking-tight">{titulo}</h2>
      <ul className="mt-3 space-y-2.5">
        {itens.map((i) => (
          <li key={i.rotulo}>
            <p className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0">{i.rotulo}</span>
              <span className="tabular-nums">{i.n}</span>
            </p>
            <div aria-hidden className="mt-1 h-2 rounded-sm bg-muted">
              <div
                className="h-full origin-left rounded-sm bg-muted-foreground"
                style={{ transform: `scaleX(${i.n / maior})` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
