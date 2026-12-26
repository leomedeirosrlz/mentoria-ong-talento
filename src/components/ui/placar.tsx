import Link from "next/link";
import { cn } from "@/lib/utils";

export type TomPlacar = "risco" | "atencao" | "ok" | "apoio" | "neutro";

export type ItemPlacar = {
  id: string;
  n: number;
  /** uma ou duas palavras: "em risco", "sem registro" */
  rotulo: string;
  tom?: TomPlacar;
  /** com destino ou ação o número vira tecla; sem nenhum dos dois é leitura */
  href?: string;
  aoTocar?: () => void;
  ativo?: boolean;
};

const COR: Record<TomPlacar, string> = {
  risco: "text-[var(--danger-text)]",
  atencao: "text-[var(--warn-text)]",
  ok: "text-[var(--ok-text)]",
  apoio: "text-[var(--info-text)]",
  neutro: "text-foreground",
};

/** Os números que respondem à tela, grandes o bastante para achar sem ler.
 *  Até quatro por tela; zero perde a cor, porque zero não pede nada. */
export function Placar({
  itens,
  rotulo,
  className,
}: {
  itens: ItemPlacar[];
  /** o que os números contam, para quem usa leitor de tela */
  rotulo: string;
  className?: string;
}) {
  const temTecla = itens.some((i) => i.href || i.aoTocar);
  return (
    <ul
      aria-label={rotulo}
      className={cn("grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3", className)}
    >
      {itens.map((i) => (
        <li key={i.id} className="min-w-0 sm:min-w-32 sm:flex-1">
          <Casa item={i} alinhada={temTecla} />
        </li>
      ))}
    </ul>
  );
}

function Casa({
  item: { n, rotulo, tom = "neutro", href, aoTocar, ativo },
  alinhada,
}: {
  item: ItemPlacar;
  /** com teclas ao lado, o número solto segue a margem delas */
  alinhada: boolean;
}) {
  const conteudo = (
    <>
      <span
        className={cn(
          "block text-[1.75rem] leading-none font-semibold tracking-tight tabular-nums sm:text-[2rem]",
          ativo ? "text-background" : n === 0 ? "text-muted-foreground" : COR[tom]
        )}
      >
        {n}
      </span>
      <span className={cn("mt-1.5 block text-sm leading-tight", ativo ? "text-background" : "text-muted-foreground")}>
        {rotulo}
      </span>
    </>
  );
  const caixa = "block w-full rounded-xl px-4 py-3 text-left";
  const tecla = cn(
    caixa,
    "outline-none transition-[background-color,box-shadow,translate] duration-100 ease-snappy focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring active:translate-y-[2px]",
    ativo
      ? "bg-foreground shadow-[var(--tecla-apertada)]"
      : "bg-(--tecla-fundo) shadow-[var(--tecla)] hover:shadow-[var(--tecla-hover)] active:shadow-[var(--tecla-apertada)]"
  );
  if (aoTocar)
    return (
      <button type="button" aria-pressed={ativo ?? false} onClick={aoTocar} className={cn(tecla, "cursor-pointer")}>
        {conteudo}
      </button>
    );
  if (href)
    return (
      <Link href={href} prefetch={false} className={tecla}>
        {conteudo}
      </Link>
    );
  return <div className={cn(caixa, !alinhada && "px-0")}>{conteudo}</div>;
}
