import { ArrowRight } from "@phosphor-icons/react/dist/ssr";

/** Pílula visual do CTA do card de campanha — o alvo real é o Link
 *  esticado do card, então isto é uma span decorativa dentro dele. */
export function PillCampanha({ rotulo }: { rotulo: string }) {
  return (
    <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-[#323232] shadow-xs transition-colors group-hover/card:bg-white/90">
      {rotulo}
      <ArrowRight
        size={13}
        aria-hidden
        className="transition-transform duration-150 group-hover/card:translate-x-0.5"
      />
    </span>
  );
}
