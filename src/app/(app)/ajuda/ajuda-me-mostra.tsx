import { MeMostra, type GuiaId } from "@/components/guia-liza";
import { getDuplasOpcoes } from "@/lib/queries";
import type { AppRole } from "@/lib/types";

/** O guia da Liza a pedido (038): leva pra tela de verdade e mostra onde
 *  tocar. Só os mentores têm guia por enquanto. */
export async function AjudaMeMostra({ papeis }: { papeis: readonly AppRole[] }) {
  const dpp = papeis.includes("mentor_dpp");
  const especialista = papeis.includes("mentor_especialista");
  if (!dpp && !especialista) return null;
  // sem dupla (ou sem rede) a linha dela só não aparece
  const [dupla] = await getDuplasOpcoes().catch(() => []);

  const itens = [
    { guia: "inicio", href: "/", rotulo: "O que fazer primeiro" },
    dupla && { guia: "dupla", href: `/duplas/${dupla.id}`, rotulo: "A página da dupla" },
    // sessão de especialista nasce de um pedido aceito, nunca daqui
    dpp && { guia: "agendar", href: "/", rotulo: "Agendar um encontro" },
    // o início já põe o pendente mais antigo na frente
    { guia: "registrar", href: "/", rotulo: "Registrar um encontro" },
    { guia: "apoio", href: "/", rotulo: "Pedir ajuda à coordenação" },
    especialista && {
      guia: "horarios",
      href: "/perfil#horarios",
      rotulo: "Abrir seus horários de atendimento",
    },
  ].filter((i) => !!i);

  return (
    <section
      aria-labelledby="ajuda-me-mostra"
      className="rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5"
    >
      <h2 id="ajuda-me-mostra" className="text-base font-semibold">
        A Liza mostra na tela
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Escolha uma tarefa e veja onde tocar. Nada é salvo sem você confirmar.
      </p>
      <ul className="mt-3 divide-y divide-border/60">
        {itens.map(({ guia, href, rotulo }) => (
          <li key={guia} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0 text-sm font-medium">{rotulo}</span>
            <MeMostra
              guia={guia as GuiaId}
              href={href}
              aria-label={`Me mostra: ${rotulo.toLowerCase()}`}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
