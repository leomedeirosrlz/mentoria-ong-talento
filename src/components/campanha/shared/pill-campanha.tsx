import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";

/** Pílula visual do CTA do banner de campanha — mesma gramática de ação dos
 *  demais banners da home; o alvo clicável é o Link esticado do card. */
export function PillCampanha({ rotulo }: { rotulo: string }) {
  return (
    <span className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#f6f6e8] px-4.5 text-xs font-semibold text-[#1e2923] shadow-xs transition-colors duration-150 group-hover/card:bg-white sm:text-sm">
      {rotulo}
      <ArrowUpRight
        size={16}
        weight="bold"
        aria-hidden
        className="transition-transform duration-200 group-hover/card:translate-x-0.5 group-hover/card:-translate-y-0.5 group-focus-within/card:translate-x-0.5 group-focus-within/card:-translate-y-0.5"
      />
    </span>
  );
}
