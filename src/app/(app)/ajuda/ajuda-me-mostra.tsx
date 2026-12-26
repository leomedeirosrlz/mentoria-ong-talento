import { MeMostra, type GuiaId } from "@/components/guia-liza";
import { Mais } from "@/components/ui/mais";
import { getDuplasOpcoes } from "@/lib/queries";
import type { AppRole } from "@/lib/types";

type Item = { guia: GuiaId; href: string; rotulo: string };

async function itensDe(papeis: readonly AppRole[]): Promise<Item[]> {
  if (papeis.includes("mentorado"))
    return [
      { guia: "jovem-inicio", href: "/jovem", rotulo: "O que fazer primeiro" },
      { guia: "jovem-agenda", href: "/jovem/agenda", rotulo: "Ver e mudar encontros" },
      { guia: "jovem-agendar", href: "/jovem/agenda", rotulo: "Marcar um encontro" },
      { guia: "jovem-avaliar", href: "/jovem", rotulo: "Avaliar um encontro" },
      { guia: "jovem-ajuda", href: "/jovem", rotulo: "Pedir ajuda à equipe" },
    ];

  const dpp = papeis.includes("mentor_dpp");
  const especialista = papeis.includes("mentor_especialista");
  // o início ("/") segue o papel principal (o primeiro da lista): o que
  // mora lá só vale pra quem vê aquele painel
  const equipe = papeis[0] === "coordenacao" || papeis[0] === "supervisor";
  const daEquipe: Item[] = equipe
    ? [
        { guia: "equipe-inicio", href: "/", rotulo: "Quem precisa de atenção" },
        { guia: "equipe-dupla", href: "/", rotulo: "Abrir a ficha de uma dupla" },
        { guia: "equipe-apoio", href: "/", rotulo: "Responder um pedido de apoio" },
      ]
    : [];
  if (!dpp && !especialista) return daEquipe;
  // sem dupla (ou sem rede) a linha dela só não aparece
  const [dupla] = await getDuplasOpcoes().catch(() => []);

  const doMentor: (Item | false | undefined)[] = [
    !equipe && { guia: "inicio", href: "/", rotulo: "O que fazer primeiro" },
    dupla && { guia: "dupla", href: `/duplas/${dupla.id}`, rotulo: "A página da dupla" },
    // sessão de especialista nasce de um pedido aceito, nunca daqui
    !equipe && dpp && { guia: "agendar", href: "/", rotulo: "Agendar um encontro" },
    // o início já põe o pendente mais antigo na frente
    !equipe && { guia: "registrar", href: "/", rotulo: "Registrar um encontro" },
    !equipe && { guia: "apoio", href: "/", rotulo: "Pedir ajuda à coordenação" },
    especialista && {
      guia: "horarios",
      href: "/perfil#horarios",
      rotulo: "Abrir seus horários de atendimento",
    },
  ];
  return [...daEquipe, ...doMentor.filter((i) => !!i)];
}

/** O guia da Liza a pedido (038): leva pra tela de verdade e mostra onde
 *  tocar. */
export async function AjudaMeMostra({
  papeis,
  recolhido,
}: {
  papeis: readonly AppRole[];
  /** uma linha que abre, pra não vir na frente das perguntas */
  recolhido?: boolean;
}) {
  const itens = await itensDe(papeis);
  if (!itens.length) return null;

  const lista = (
    <ul className="divide-y divide-border/60">
      {itens.map(({ guia, href, rotulo }) => (
        <li key={guia} className="flex items-center justify-between gap-3 py-2">
          <span className="min-w-0 text-sm font-medium">{rotulo}</span>
          <MeMostra
            // todo item traz o próprio href
            guia={guia as "dupla"}
            href={href}
            aria-label={`Me mostra: ${rotulo.toLowerCase()}`}
          />
        </li>
      ))}
    </ul>
  );
  const promessa = "Nada é salvo sem você confirmar.";

  if (recolhido)
    return (
      <Mais rotulo="A Liza mostra na tela">
        <p className="text-sm text-muted-foreground">{promessa}</p>
        {lista}
      </Mais>
    );

  return (
    <section
      aria-labelledby="ajuda-me-mostra"
      className="rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5"
    >
      <h2 id="ajuda-me-mostra" className="text-base font-semibold">
        A Liza mostra na tela
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Escolha uma tarefa e veja onde tocar. {promessa}
      </p>
      <div className="mt-3">{lista}</div>
    </section>
  );
}
