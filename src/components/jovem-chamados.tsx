"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { ChamadoFilaItem, ChamadoTimelineItem, Profile } from "@/lib/types";
import { CHAMADO_CATEGORIA_LABEL } from "@/lib/ciclo";
import { cn } from "@/lib/utils";
import { ChamadoDetalhe } from "@/components/chamado-detalhe";
import { Mais } from "@/components/ui/mais";
import { ChamadoStatusBadge, UrgenciaMarca, relTempo } from "@/components/chamados-shared";

/** O que o jovem lê no lugar do nome interno da categoria (o gravado não muda). */
const CATEGORIA_JOVEM: typeof CHAMADO_CATEGORIA_LABEL = {
  agenda: "Encontros e horários",
  metodologia: "Mentoria",
  plataforma: "Com o app",
  urgencia: "Urgente",
  outro: "Outro assunto",
};

/** "Meus pedidos" do jovem na home (0084): os chamados dele com a conversa
 *  pública — sem comentário interno, sem nome de quem respondeu, sem existir
 *  na fila do mentor. A seção é a âncora `#apoio` da home — links antigos de
 *  `/jovem/perfil?c=<id>` são redirecionados pra cá pela página do perfil. */
export function JovemChamados({
  itens,
  detalhe,
  meuId,
  meuNome,
  cSel,
}: {
  itens: ChamadoFilaItem[];
  detalhe: {
    chamado: ChamadoFilaItem;
    timeline: ChamadoTimelineItem[];
    equipe: Pick<Profile, "id" | "nome" | "nome_social" | "role">[];
  } | null;
  meuId: string;
  meuNome: string;
  cSel: string | null;
}) {
  const router = useRouter();
  const vivos = itens.filter(
    (c) => c.status === "aberto" || c.status === "em_atendimento"
  );
  const resolvidos = itens.filter((c) => !vivos.includes(c));
  const linha = (c: ChamadoFilaItem, i: number) => (
            <li
              key={c.id}
              className="animate-enter min-w-0"
              style={{ "--i": Math.min(i, 10) } as CSSProperties}
            >
              {/* mesma linha de duas linhas da fila: assunto em cima,
                  contexto+tempo e o status embaixo. O contexto do jovem é
                  a categoria — o "dupla de" da fila repetiria o nome dele.
                  O número CHA não aparece: é ruído de protocolo */}
              <Link
                href={`/jovem?c=${c.id}#apoio`}
                prefetch={false}
                aria-current={cSel === c.id ? "true" : undefined}
                className={cn(
                  "-mx-2 block min-h-11 rounded-lg px-2 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:-mx-3 sm:px-3",
                  cSel === c.id ? "bg-muted/70" : "hover:bg-muted/40"
                )}
              >
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 break-words text-sm leading-snug">
                    {c.assunto}
                  </p>
                  {c.categoria === "urgencia" && (
                    <UrgenciaMarca className="mt-px" />
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {[CATEGORIA_JOVEM[c.categoria], relTempo(c.updated_at)]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <ChamadoStatusBadge
                    status={c.status}
                    dono={c.atribuido_nome}
                    visao="autor"
                    className="shrink-0"
                  />
                </div>
              </Link>
            </li>
  );
  // REALIZA-424: sem pedidos a seção não ocupa a tela — a home já tem o
  // botão de pedir ajuda, um card vazio aqui só repete espaço
  if (itens.length === 0 && !(detalhe && cSel === detalhe.chamado.id)) {
    return null;
  }
  return (
    <section
      id="apoio"
      aria-labelledby="jovem-chamados-titulo"
      className="scroll-mt-20 rounded-xl bg-card p-5 shadow-[var(--shadow-border)] sm:p-6"
    >
      <h2 id="jovem-chamados-titulo" className="text-lg font-semibold tracking-tight">
        Meus pedidos de ajuda
      </h2>
      <p className="text-xs text-muted-foreground">Só você e a equipe veem.</p>

      {detalhe && cSel === detalhe.chamado.id ? (
        <div className="mt-4">
          <ChamadoDetalhe
            key={detalhe.chamado.id}
            papel="mentorado"
            meuId={meuId}
            meuNome={meuNome}
            chamado={detalhe.chamado}
            timeline={detalhe.timeline}
            equipe={detalhe.equipe}
            onVoltar={() => router.push("/jovem#apoio")}
            // aqui o detalhe substitui a lista — o voltar precisa existir
            // no desktop também, senão não há caminho de volta
            voltarDesktop
          />
        </div>
      ) : itens.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Você ainda não pediu ajuda por aqui. Quando precisar, é o botão
          “Pedir ajuda” da sua home.
        </p>
      ) : (
        <>
          {vivos.length > 0 && (
            <ul className="mt-3 divide-y divide-border/60 border-t border-border/60">
              {vivos.map(linha)}
            </ul>
          )}
          {resolvidos.length > 0 && (
            <Mais
              rotulo="Resolvidos"
              resumo={String(resolvidos.length)}
              className="mt-2 border-t border-border/60"
            >
              <ul className="divide-y divide-border/60">{resolvidos.map(linha)}</ul>
            </Mais>
          )}
        </>
      )}
    </section>
  );
}
