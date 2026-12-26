"use client";

import Link from "next/link";
import { Check, UserCheck } from "@phosphor-icons/react";
import type { JovemEspecialista } from "@/lib/types";
import type { VarianteCardEsp } from "@/lib/jovem-especialista";
import { EspecialistaCatalogoCard } from "@/components/especialista-catalogo-card";
import { Button } from "@/components/ui/button";

/** Card do cardápio de especialistas do jovem (WP6-R2 + 023): a anatomia
 *  rica mora no EspecialistaCatalogoCard compartilhado; aqui ficam a
 *  variante de estado por especialista (resolvida pelo caller via
 *  varianteDoCard), a preferência e a SELEÇÃO — o pedido não é mais
 *  modal: o CTA seleciona o card (aria-pressed + selo "Selecionado") e o
 *  wrapper monta o painel de horário+texto sob a grade. `null` no
 *  onSelecionar = o card "Qualquer especialista" do mural. */
export function JovemEspecialistaCard({
  e,
  variante,
  preferido,
  onTogglePreferencia,
  selecionado,
  travado,
  idCta,
  onSelecionar,
  lotado,
  href,
}: {
  e: JovemEspecialista;
  /** Estado do card pra ESTE jovem — resolve quem é o especialista pra ele
   *  (trilha ativa > pedido em andamento > sem vagas > agenda fechada >
   *  disponível). */
  variante: VarianteCardEsp;
  /** Marcado como preferência no wrapper — vira chip "Sua preferência". */
  preferido: boolean;
  onTogglePreferencia: () => void;
  /** Este card é o alvo do painel aberto — selo + aria-pressed (texto
   *  visível, não só cor). */
  selecionado?: boolean;
  /** Enviando o pedido — a seleção trava até a resposta da action. */
  travado?: boolean;
  /** id do CTA de seleção — o wrapper devolve o foco a ele ao fechar. */
  idCta?: string;
  /** Seleciona o alvo do pedido — `null` = o card "Qualquer especialista". */
  onSelecionar: (espId: string | null) => void;
  /** teto de pedidos em aberto já batido — o CTA sai de todos os cards */
  lotado: boolean;
  /** Ficha da pessoa no diretório — o bloco nome/avatar vira link. */
  href?: string;
}) {
  const primeiro = (e.nome_social || e.nome).split(" ")[0];

  const badge: { texto: string; cls: string } | null = selecionado
    ? {
        texto: "Selecionado",
        cls: "border-[var(--ok)]/50 bg-[var(--ok)]/10 text-[var(--ok-text)]",
      }
    : variante === "sua"
      ? {
          texto: "Seu especialista",
          cls: "border-[var(--ok)]/50 text-[var(--ok-text)]",
        }
      : variante === "andamento"
        ? {
            texto: "Pedido em andamento",
            cls: "border-[var(--warn)]/60 text-[var(--warn-text)]",
          }
        : variante === "sem_vagas"
          ? { texto: "Sem vagas", cls: "text-muted-foreground" }
          : variante === "sem_agenda"
            ? { texto: "Agenda não aberta", cls: "text-muted-foreground" }
            : preferido
              ? {
                  texto: "Sua preferência",
                  cls: "border-[var(--warn)]/60 text-[var(--warn-text)]",
                }
              : null;

  const rodape =
    variante === "andamento" ? (
      <p className="text-xs leading-relaxed text-muted-foreground">
        Seu pedido já está em aberto.{" "}
        <a
          href="#pedidos"
          className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-2 md:pointer-fine:min-h-0"
        >
          Ver meus pedidos
        </a>
      </p>
    ) : lotado ? (
      <p className="text-xs text-muted-foreground">
        Você já tem 3 pedidos abertos (limite por ciclo). Assim que um for
        respondido, dá pra pedir outro.
      </p>
    ) : variante === "sua" ? (
      <Button
        id={idCta}
        size="sm"
        variant="outline"
        className="w-full"
        aria-pressed={selecionado}
        disabled={travado}
        onClick={() => onSelecionar(e.id)}
      >
        Pedir próxima sessão
      </Button>
    ) : variante === "sem_vagas" || variante === "sem_agenda" ? (
      <>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {variante === "sem_vagas"
            ? "Agenda cheia no momento. Seu pedido vai pro mural."
            : "Ainda não liberou horários. Seu pedido vai pro mural."}
        </p>
        <Button
          id={idCta}
          size="sm"
          variant="outline"
          className="w-full"
          disabled={travado}
          onClick={() => onSelecionar(null)}
        >
          Pedir pro mural
        </Button>
      </>
    ) : preferido ? (
      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={onTogglePreferencia}
            aria-pressed
            title="Tocar de novo desmarca a preferência"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--warn)]/60 bg-[var(--role-mentorado)]/15 px-3 font-medium text-[var(--warn-text)] transition-colors hover:bg-[var(--role-mentorado)]/25"
          >
            <Check size={12} weight="bold" aria-hidden />
            Sua preferência
          </button>
          <span className="text-muted-foreground">
            falta enviar o pedido
          </span>
        </p>
        <Button
          id={idCta}
          size="sm"
          className="w-full"
          aria-pressed={selecionado}
          disabled={travado}
          onClick={() => onSelecionar(e.id)}
        >
          Continuar pedido com {primeiro}
        </Button>
      </div>
    ) : (
      <div className="space-y-2">
        <Button
          id={idCta}
          size="sm"
          className="w-full"
          aria-pressed={selecionado}
          disabled={travado}
          onClick={() => onSelecionar(e.id)}
        >
          Pedir trilha com {primeiro}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="w-full"
          onClick={onTogglePreferencia}
        >
          <UserCheck size={15} aria-hidden />
          Marcar como preferência
        </Button>
      </div>
    );

  return (
    <EspecialistaCatalogoCard
      // no cardápio do jovem só entra o que ajuda a escolher; bio e
      // currículo moram no perfil ("Ver perfil")
      e={{
        ...e,
        bio: null,
        experiencia_previa: null,
        formacao_externa: null,
        voluntariado: null,
      }}
      badge={badge}
      href={href}
      rodape={
        <>
          {rodape}
          {href && (
            <Link
              href={href}
              prefetch={false}
              className="flex min-h-11 items-center justify-center rounded-md text-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Ver perfil
            </Link>
          )}
        </>
      }
    />
  );
}
