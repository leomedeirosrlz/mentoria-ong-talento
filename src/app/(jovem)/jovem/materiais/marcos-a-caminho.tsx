import Link from "next/link";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { ConquistaEmblema } from "@/components/conquista-emblema";
import type { MarcoAcao } from "@/lib/conquistas";
import { cn } from "@/lib/utils";

/** "Próximo marco" no topo da jornada (REALIZA-485/515 + 528) — SÓ o
 *  primeiro marco de ação ainda não ganho (1º encontro, avaliação, PDM,
 *  jornada completa), com o que falta em texto e a barra quando conta.
 *  Os já conquistados moram na estante do perfil ("Ver conquistas"),
 *  nunca repetidos aqui — a faixa deixou de listar todos porque lia
 *  como "conquistas a caminho" o que já era dela. Com tudo ganho, vira
 *  o estado de conclusão. Server: sem gesto próprio — não compete com
 *  agendar/registrar.
 *
 *  `embutido` (528): a faixa era um SEGUNDO card logo abaixo do hero —
 *  dois cromos de card + o gap empurravam o acervo pra quase 400px de
 *  dobra no mobile. No hero do Materiais ela entra embutida: perde o
 *  cromo próprio (rounded/shadow/padding) e vira uma zona dividida por
 *  border-t, como a linha "Próxima parada" acima dela. A landmark e o
 *  heading ficam — a região continua nomeada. Nos fallbacks da página
 *  (sem jornada/cronograma) ela segue cartão independente. */
export function MarcosACaminho({
  marcos,
  embutido = false,
}: {
  marcos: MarcoAcao[];
  /** dentro do card do hero: sem cromo próprio, compacto. */
  embutido?: boolean;
}) {
  if (!marcos.length) return null;
  const proximo = marcos.find((m) => m.proximo) ?? null;
  return (
    <section
      aria-labelledby="proximo-marco-titulo"
      className={
        embutido
          ? "border-t border-border/60 pt-3"
          : "animate-enter max-sm:border-t max-sm:border-border max-sm:pt-5 sm:rounded-xl sm:bg-card sm:p-6 sm:shadow-[var(--shadow-border)]"
      }
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="proximo-marco-titulo"
          className={cn(
            "font-semibold",
            embutido ? "text-sm" : "text-base"
          )}
        >
          {proximo ? "Próximo marco" : "Jornada completa"}
        </h2>
        <Link
          href="/jovem/perfil#conquistas"
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8"
        >
          Ver conquistas
          <CaretRight size={14} aria-hidden />
        </Link>
      </div>
      {proximo ? (
        <div
          className={cn(
            "flex min-w-0 items-start",
            embutido ? "mt-2 gap-2.5" : "mt-4 gap-3"
          )}
        >
          <ConquistaEmblema
            glifo={proximo.glifo}
            tom={proximo.tom}
            size={embutido ? 32 : 40}
            estado="proximo"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium leading-tight">
              {proximo.titulo}
            </p>
            {proximo.linha && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {proximo.linha}
              </p>
            )}
            {proximo.progresso && (
              <div
                role="progressbar"
                aria-label={`${proximo.progresso.atual} de ${proximo.progresso.alvo} · ${proximo.titulo}`}
                aria-valuemin={0}
                aria-valuemax={proximo.progresso.alvo}
                aria-valuenow={proximo.progresso.atual}
                className="mt-1.5 h-1 max-w-56 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="fill-grow h-full rounded-full bg-[var(--destaque)]"
                  style={{
                    width: `${Math.min(100, (proximo.progresso.atual / proximo.progresso.alvo) * 100)}%`,
                  }}
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        <p
          className={cn(
            "text-sm text-muted-foreground",
            embutido ? "mt-2" : "mt-4"
          )}
        >
          Você fez todos os marcos da jornada. Suas conquistas estão no
          perfil.
        </p>
      )}
    </section>
  );
}
